-- Oracle 19c/26ai compatible bootstrap. NOT APPLIED OR LIVE-TESTED.
-- Run as ADMIN in the dedicated ZENITHSOCIAL database only.
-- SOCIAL_OWNER has no login password. Runtime account is created privately later.
create user social_owner no authentication quota 50M on data;
create table social_owner.social_config (
 singleton number primary key check(singleton=1), owner_oid varchar2(36) not null
);
create table social_owner.social_content (
 id varchar2(30) primary key, document clob not null check(document is json),
 revision number default 1 not null, updated_at timestamp with time zone default systimestamp not null
);
create table social_owner.social_audit (
 audit_id number generated always as identity primary key,
 content_id varchar2(30) not null, owner_oid varchar2(36) not null,
 revision number not null, document clob not null check(document is json),
 recorded_at timestamp with time zone default systimestamp not null
);
create or replace package social_owner.social_api authid definer as
 procedure read_content(p_owner varchar2,p_result out clob);
 procedure write_content(p_owner varchar2,p_id varchar2,p_document clob,p_expected number,p_revision out number,p_saved out clob);
end;
/
create or replace package body social_owner.social_api as
 procedure check_owner(p_owner varchar2) is expected varchar2(36);
 begin
  select owner_oid into expected from social_owner.social_config where singleton=1;
  if p_owner is null or p_owner<>expected then raise_application_error(-20001,'Owner required');end if;
 end;
 procedure read_content(p_owner varchar2,p_result out clob) is
 begin
  check_owner(p_owner);
  select coalesce(json_arrayagg(json_object('document' value document format json,'revision' value revision returning clob) order by id returning clob),to_clob('[]')) into p_result from social_owner.social_content;
 end;
 procedure write_content(p_owner varchar2,p_id varchar2,p_document clob,p_expected number,p_revision out number,p_saved out clob) is
  old_doc clob; old_rev number; doc json_object_t; old_obj json_object_t;
  platform varchar2(30); risk varchar2(10); status varchar2(10);
 begin
  check_owner(p_owner);
  select document,revision into old_doc,old_rev from social_owner.social_content where id=p_id for update;
  if p_expected is null or p_expected<>old_rev then raise_application_error(-20002,'Revision conflict');end if;
  doc:=json_object_t.parse(p_document);old_obj:=json_object_t.parse(old_doc);
  if doc.get_string('id') is null or doc.get_string('id')<>p_id or doc.get_string('platform') is null or doc.get_string('platform')<>old_obj.get_string('platform') then raise_application_error(-20003,'Identity immutable');end if;
  platform:=doc.get_string('platform');risk:=doc.get_string('risk');status:=doc.get_string('status');
  if platform is null or platform not in ('Facebook','Instagram','LinkedIn') or risk is null or risk not in ('GREEN','AMBER','RED') or status is null or status not in ('draft','review','approved','blocked') then raise_application_error(-20003,'Invalid state');end if;
  if doc.get_string('caption') is null or doc.get_string('title') is null or doc.get_string('timezone') is null or doc.get_string('timezone')<>'Europe/London' then raise_application_error(-20003,'Required fields missing');end if;
  doc.remove('status');old_obj.remove('status');
  if dbms_lob.compare(doc.to_clob(),old_obj.to_clob())<>0 then status:='draft';end if;
  doc.put('status',status);
  if status='approved' and (risk='RED' or (platform='Instagram' and (not doc.has('asset_ready') or doc.get_boolean('asset_ready') is null or not doc.get_boolean('asset_ready')))) then raise_application_error(-20003,'Approval blocked');end if;
  p_saved:=doc.to_clob();p_revision:=old_rev+1;
  update social_owner.social_content set document=p_saved,revision=p_revision,updated_at=systimestamp where id=p_id;
  insert into social_owner.social_audit(content_id,owner_oid,revision,document) values(p_id,p_owner,p_revision,p_saved);
  -- Caller commits content and audit atomically. No direct table grants to runtime.
 end;
end;
/
-- Check compilation: select name,type,line,text from all_errors where owner='SOCIAL_OWNER';
-- Create SOCIAL_RUNTIME with a private password through Database Actions user UI.
-- Grant CREATE SESSION to SOCIAL_RUNTIME, then:
-- grant execute on social_owner.social_api to social_runtime;
-- No table permissions, DDL roles, ADMIN credentials or public REST enablement.
