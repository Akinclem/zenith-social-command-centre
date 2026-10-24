import p1 from './curated/pack-01.json' with {type:'json'};
import p2 from './curated/pack-02.json' with {type:'json'};
import p3 from './curated/pack-03.json' with {type:'json'};
import p4 from './curated/pack-04.json' with {type:'json'};
import p5 from './curated/pack-05.json' with {type:'json'};
import p6 from './curated/pack-06.json' with {type:'json'};
import p7 from './curated/pack-07.json' with {type:'json'};
import p8 from './curated/pack-08.json' with {type:'json'};
import p9 from './curated/pack-09.json' with {type:'json'};
import p10 from './curated/pack-10.json' with {type:'json'};
import p11 from './curated/pack-11.json' with {type:'json'};
import p12 from './curated/pack-12.json' with {type:'json'};
import p13 from './curated/pack-13.json' with {type:'json'};
import p14 from './curated/pack-14.json' with {type:'json'};
export async function loadCollection(){return {version:1,assets:[...p1.assets,...p2.assets,...p3.assets,...p4.assets,...p5.assets,...p6.assets,...p7.assets,...p8.assets,...p9.assets,...p10.assets,...p11.assets,...p12.assets,...p13.assets,...p14.assets]};}
