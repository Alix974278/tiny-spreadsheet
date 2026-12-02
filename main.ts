import fs from'node:fs';
const e1='#DIV/0!',e2='#VALUE!',e3='#REF!',e4='#NAME?',e5='#N/A',e6='#NUM!';
const E=s=>({e:s});
const T2=v=>{if(v?.e)throw v;return v};
const Av=x=>T2(Ev(x));
const Ai=x=>Math.trunc(T2(N(T2(Ev(x)))));
let C={},O=[],M=new Map(),Y=new Set(),T,p;
function N(v){if(v===+v)return v;if(v===!!v)return v?1:0;if(v===undefined)return 0;if(v?.e)return v;let s=v.trim();if(s==''||/[^0-9.eE%+-]/.test(s))return E(e2);let n=+s.replace(/%$/,'');if(isNaN(n))return E(e2);return s.endsWith('%')?n/100:n}
function X(v){if(v===v+'')return v;if(v===undefined)return '';if(v===!!v)return v?'TRUE':'FALSE';if(v?.e)return v;return''+(+v.toPrecision(15))}
function B(v){if(v===!!v)return v;if(v===+v)return v!==0;if(v===undefined)return false;if(v?.e)return v;let s=v.toLowerCase();return s=='true'?true:s=='false'?false:E(e2)}
function Rk(v){return v===+v?0:v===v+''?1:2}
function Cp(a,b){if(a===undefined&&b===undefined)return 0;let Bl=(x,y)=>x===undefined?(y===+y?0:y===y+''?'':!1):x;a=Bl(a,b);b=Bl(b,a);let x=Rk(a),y=Rk(b);if(x!=y)return x<y?-1:1;if(a===+a)return a<b?-1:a>b?1:0;if(a===a+''){a=a.toLowerCase();b=b.toLowerCase();return a<b?-1:a>b?1:0}return a==b?0:a?1:-1}
const W=/^\$?([A-Z])\$?(\d+)$/;
function K(s){return(s.match(/\d+(\.\d+)?|"(?:[^"]|"")*"|[A-Za-z$][\w$]*|<>|<=|>=|[=<>+\-*\/^%(),:&]/g)||[]).map(t=>{let c=t[0];return/\d/.test(c)?[0,+t]:c=='"'?[1,t.slice(1,-1).replace(/""/g,'"')]:/[A-Za-z$]/.test(c)?[2,t]:[3,t]})}
function P(m){let l=U();for(;;){let t=T[p];if(!t||t[0]!=3)break;let o=t[1],q=o=='&'?1:'+-'.includes(o)?2:'*/'.includes(o)?3:o=='^'?4:'=<><=>='.includes(o)?0:-1;if(q<m)break;p++;l=[9,o,l,P(q+1)]}return l}
function U(){let t=T[p];if(t?.[0]==3&&'+-'.includes(t[1])){p++;let a=U();return t[1]=='-'?[7,'-',a]:a}let e=A();while(T[p]?.[0]==3&&T[p][1]=='%'){p++;e=[8,e]}return e}
function A(){let t=T[p++];if(t[0]<2)return t;if(t[0]==3){let e=P(0);p++;return e}let w=t[1].toUpperCase();if(T[p]?.[0]==3&&T[p][1]=='('){p++;let a=[];if(T[p]?.[0]!=3||T[p][1]!=')'){for(;;){a.push(P(0));if(T[p][1]!=',')break;p++}}p++;return[6,w,a]}if(w=='TRUE'||w=='FALSE')return[2,w=='TRUE'];let m=W.exec(w);if(m){let c=m[1].charCodeAt(0)-65,r=+m[2];if(T[p]?.[0]==3&&T[p][1]==':'){p++;let u=T[p++],n=W.exec(u[1].toUpperCase()),d=n[1].charCodeAt(0)-65,e=+n[2];return[5,c<d?c:d,r<e?r:e,c>d?c:d,r>e?r:e]}return[4,c,r]}return[3]}
function L(c){if(c[0]=='='){try{T=K(c.slice(1));p=0;let n=P(0);if(p!=T.length)throw 0;return n}catch{return[3]}}if(c[0]=="'")return c.slice(1);if(c=='TRUE'||c=='FALSE')return c=='TRUE';if(/^-?\d+(\.\d+)?$/.test(c))return +c;return c}
function Wb(t){t.replace(/([A-Z]\d+)\t([^\n]*)/g,(m,r,c)=>{let k=(r.charCodeAt(0)-65)+','+r.slice(1);C[k]=L(c);if(c[0]=='=')O.push(k)})}
function J(n,o){let k=n[0];if(k==4)o.add(n[1]+','+n[2]);else if(k==5){for(let r=n[2];r<=n[4];r++)for(let c=n[1];c<=n[3];c++)o.add(c+','+r)}else if(k==6)for(let x of n[2])J(x,o);else if(k==7||k==8)J(n[k==7?2:1],o);else if(k==9){J(n[2],o);J(n[3],o)}}
function Cy(f){let v=new Set();return(function r(k){if(v.has(k))return 0;v.add(k);let o=new Set();J(C[k],o);for(let x of o){if(x==f)return 1;if(Array.isArray(C[x])&&r(x))return 1}return 0})(f)}
function V(c,r){let k=c+','+r,cl=C[k];if(cl===undefined)return undefined;if(!Array.isArray(cl))return cl;if(Y.has(k))return E('#CIRC!');if(M.has(k))return M.get(k);let v;try{v=Ev(cl)}catch(e){v=e}M.set(k,v);return v}
function Rc(n){if(n[0]==4)return[V(n[1],n[2])];if(n[0]!=5)return null;let o=[];for(let r=n[2];r<=n[4];r++)for(let c=n[1];c<=n[3];c++)o.push(V(c,r));return o}
function Rd(n){return n[0]==4?[n[1],n[2],1,1]:[n[1],n[2],n[3]-n[1]+1,n[4]-n[2]+1]}
function Ev(n){if(n[0]<3)return n[1];if(n[0]==3)return E(e4);if(n[0]==4)return V(n[1],n[2]);if(n[0]==5)return E(e2);if(n[0]==7){if(n[1]=='+')return Ev(n[2]);let v=T2(N(Ev(n[2])));return Fn(-v)}if(n[0]==8){let v=T2(N(Ev(n[1])));return Fn(v/100)}return n[0]==9?H(n):Cc(n)}
const Fn=x=>isFinite(x)?x:E(e6);
function H(n){let l=T2(Ev(n[2])),r=T2(Ev(n[3])),o=n[1];if(o=='&')return X(l)+X(r);if('=<><=>='.includes(o)){let c=Cp(l,r);return{'=':c==0,'<>':c!=0,'<':c<0,'>':c>0,'<=':c<=0,'>=':c>=0}[o]}let a=T2(N(l)),b=T2(N(r));if(o=='+'||o=='-'||o=='*')return Fn({'+':a+b,'-':a-b,'*':a*b}[o]);if(o=='/'){if(b==0)return E(e1);return Fn(a/b)}if(o=='^'){if(a==0&&b==0)return E(e6);if(a==0&&b<0)return E(e1);let x=Math.pow(a,b);if(isNaN(x))return E(e6);return Fn(x)}return E(e2)}
function Lk(v,cs,t){let d=null;for(let i=0;i<cs.length;i++){let c=cs[i];if(c===undefined||c?.e)continue;if(Rk(c)!=Rk(v))continue;let m=Cp(c,v);if(t==0){if(m==0)return i}else{if(t==1?m>0:m<0)break;d=i}}return d}
function It(a,f){for(let x of a){let c=Rc(x);if(c){for(let v of c)f(v,1)}else f(Ev(x),0)}}
function Cc(n){let a=n[2],w=n[1],Ck=(l,h)=>a.length<l||a.length>h;switch(w){
case 'SUM':case 'AVERAGE':case 'MIN':case 'MAX':{if(!a.length)return E(e2);let s=[],t=0;It(a,(v,g)=>{T2(v);let x=g?v:T2(N(v));if(x===+x)s.push(x)});for(let v of s)t+=v;return w=='SUM'?Fn(t):w=='AVERAGE'?(!s.length?E(e1):Fn(t/s.length)):!s.length?0:w=='MIN'?Math.min(...s):Math.max(...s)}
case 'COUNT':{if(!a.length)return E(e2);let c=0;It(a,(v,g)=>{if(g){if(v===+v)c++}else if(v===+v||v===!!v)c++;else if(v===v+''){let z=N(v);if(!z?.e)c++}});return c}
case 'IF':{if(Ck(2,3))return E(e2);let b=T2(B(Av(a[0])));if(b)return Ev(a[1]);return a.length==3?Ev(a[2]):false}
case 'VLOOKUP':{if(Ck(3,4))return E(e2);let v=Av(a[0]);if(v===undefined)return E(e5);let t=a[1];if(t[0]!=4&&t[0]!=5)return E(e2);let cn=Ai(a[2]),ap=true;if(a.length==4)ap=T2(B(Av(a[3])));if(cn<1)return E(e2);let d=Rd(t);if(cn>d[2])return E(e3);let pos=Lk(v,Rc([5,d[0],d[1],d[0],d[1]+d[3]-1]),ap?1:0);if(pos==null)return E(e5);return V(d[0]+cn-1,d[1]+pos)}
case 'INDEX':{if(Ck(2,3))return E(e2);let g=a[0];if(g[0]!=4&&g[0]!=5)return E(e2);let ri=Ai(a[1]),ci=1,d=Rd(g);if(a.length==2){if(d[3]==1&&d[2]>1){ci=ri;ri=1}}else ci=Ai(a[2]);if(ri<1||ci<1)return E(e2);if(ri>d[3]||ci>d[2])return E(e3);return V(d[0]+ci-1,d[1]+ri-1)}
case 'MATCH':{if(Ck(2,3))return E(e2);let v=Av(a[0]);if(v===undefined)return E(e5);let g=a[1];if(g[0]!=4&&g[0]!=5)return E(e2);let ty=1;if(a.length==3){let t=Ai(a[2]);ty=t>0?1:t<0?-1:0}let d=Rd(g);if(d[3]>1&&d[2]>1)return E(e5);let pos=Lk(v,Rc(g),ty);if(pos==null)return E(e5);return pos+1}
case 'CONCAT':{if(!a.length)return E(e2);let o='';It(a,(v,g)=>{T2(v);o+=X(v)});return o}
case 'LEFT':case 'RIGHT':{if(Ck(1,2))return E(e2);let tx=X(Av(a[0])),m=1;if(a.length==2)m=Ai(a[1]);if(m<0)return E(e2);return w=='LEFT'?tx.slice(0,m):m==0?'':tx.slice(-m)}
case 'LEN':{if(Ck(1,1))return E(e2);let tx=X(Av(a[0]));return tx.length}
case 'DATE':{if(Ck(3,3))return E(e2);let q=[];for(let x of a)q.push(Ai(x));let y=q[0],m=q[1],d=q[2];if(y<1900||y>9999)return E(e6);let y2=y+Math.floor((m-1)/12),m2=((m-1)%12+12)%12+1;if(y2>=0&&y2<100)return E(e6);let s=Date.UTC(y2,m2-1,1)/864e5+25569+d-1;if(!(s>=61&&s<=2958465))return E(e6);return s}
case 'YEAR':case 'MONTH':case 'DAY':{if(Ck(1,1))return E(e2);let s=Math.floor(T2(N(Av(a[0]))));if(s<61||s>2958465)return E(e6);let g=new Date((s-25569)*864e5).toISOString().slice(0,10).split('-').map(Number);return w=='YEAR'?g[0]:w=='MONTH'?g[1]:g[2]}
default:return E(e4)}}
function Fv(v){if(v===+v)return v+'';if(v===v+'')return JSON.stringify(v);if(v===undefined)return '0';if(v?.e)return v.e;return v?'TRUE':'FALSE'}
const{MAKEFUN_INPUT_DIR:Id='/input',MAKEFUN_OUTPUT_DIR:Od='/output'}=process.env;
for(let d of fs.readdirSync(Id).sort()){let t=fs.readFileSync(Id+'/'+d+'/workbook.txt','utf8');C={};O=[];M.clear();Y.clear();Wb(t);for(let f of O)if(Cy(f))Y.add(f);let o='';for(let k of O){let j=k.split(',');o+=String.fromCharCode(65+ +j[0])+j[1]+'\t'+Fv(V(+j[0],+j[1]))+'\n'}fs.mkdirSync(Od+'/'+d,{recursive:true});fs.writeFileSync(Od+'/'+d+'/values.txt',o)}
