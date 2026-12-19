#version 330
// Light on lacquer, two turning silk leaves and a brass astronomical instrument.
uniform sampler2D paper, night, ink;
uniform vec2 size;
uniform float f;
out vec4 result;
const float tau=6.2831853;
const vec3 brass=vec3(1.,.706,.346);
const vec3 black=vec3(.012);
const vec3 ivory=vec3(1.,.945,.814);
const vec3 red=vec3(.74,.112,.044);
#define S smoothstep
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float line(float d,float w){return 1.-S(.0,w,abs(d));}
float noise(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
}
float wash(vec2 p){
    vec2 a=floor(p),b=fract(p);
    b=b*b*(3.-2.*b);
    return mix(mix(noise(a),noise(a+vec2(1,0)),b.x),
               mix(noise(a+vec2(0,1)),noise(a+1.),b.x),b.y);
}
float fibre(vec2 p){
    return .55*wash(p)+.26*wash(2.41*p)+.13*wash(6.2*p)+.06*wash(12.*p);
}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
float marks(float a,float count,float width){
    return line(fract(a*count/tau+.5)-.5,width);
}
// Intersect the camera ray with the rotating engraved disk. Keep graduation widths
// in object space, but integrate the fine edges across the pixel footprint.
vec3 dial(vec3 scene,vec2 p,float spin,float pitch,float roll,float scale,float time){
    vec2 xy=turn(roll)*p;
    float z=2.7/(2.7+xy.y*tan(pitch));
    vec2 q=xy*z/vec2(1.,cos(pitch))/scale;
    float r=length(q),d=r-.405;
    float a=atan(q.y,q.x), m=a+spin;
    float pixel=1./(min(size.x,size.y)*scale);
    float grain=noise(floor(vec2(r*610.,m*459.)));
    float light=pow(max(.0,cos(a-.029*time+1.)),12.)+.95*pow(max(.0,cos(a+.031*time+2.1)),38.);
    float texture=.65+.24*grain+.11*sin(r*2650.+grain);
    float edge=max(.0015,pixel*1.4);
    float teeth=marks(m,180.,max(.082,pixel*80.))*line(d+.008,.013);
    teeth+=marks(m,36.,.057)*line(d,.029)+marks(m,12.,.022)*line(d,.039);
    float rings=line(d+.026,edge)+line(d-.023,edge)+.45*line(d-.028,edge)
               +.65*line(d-.067,edge)+.55*line(d+.089,edge);
    float brassBand=1.-S(.017,.021,abs(d+.0015));
    float planet=length(q-.362*vec2(cos(-spin),sin(-spin)));
    float rivets=length(vec2(d-.048,(fract(m*12./tau+.5)-.5)*.23));
    rings+=line(planet-.016,edge)+line(rivets-.006,edge)+line(rivets,edge*2.);
    vec3 metal=mix(brass,ivory,clamp(.65*light,0.,1.))*texture;
    vec3 col=mix(scene,metal*(.19+.63*light),brassBand*.97);
    col+=metal*(light+.29)*(rings+teeth*.93);
    col+=metal*line(d+.020,.0045)*(.74+light)*(.68+.32*sin(180.*m));
    col=mix(col,metal*(.87+light),1.-S(.009,.012,planet));
    return col;
}
// A sheet curls around a moving cylinder. Arc length maps the reverse side.
vec3 page(vec3 top,vec3 next,vec2 p,vec2 dir,float start,vec2 gate) {
    float radius=.099;
    float range=dot(.5*gate,abs(dir))+.21;
    float along=dot(p,vec2(dir.y,-dir.x));
    float x=dot(p,dir)+.047*along*along+.017*sin(4.*along);
    vec3 sum=vec3(0.);
    for (int i=0;i<6;i++){
        float progress=S(start,start+8.,f+(float(i)-2.5)*.051);
        float d=x-range*(2.*progress-1.);
        float arc=asin(clamp(d/radius,0.,.9999));
        vec2 uv=.5+(p+dir*((3.14159-arc)*radius-d))/gate;
        vec3 pigment=textureLod(paper,1.-abs(mod(uv,2.)-1.),1.1).rgb;
        vec3 fold=mix(pigment,ivory,.28)*(.23+.69*sin(arc+.035));
        fold+=brass*(.33*line(arc-.74,.51)+.16*line(arc-.91,.12));
        vec3 lower=next*(1.-.65*line(d+.008,.163)-.27*line(d,.034));
        sum+=mix(lower,mix(fold,top,S(radius-.004,radius+.004,d)),S(-.004,.004,d));
    }
    return sum/6.;
}
void main(){
    vec2 uv=gl_FragCoord.xy/size;
    float small=min(size.x,size.y);
    vec2 gate=size/small, p=(uv-.5)*gate;
    bool mobile=size.x<size.y;
    float l=length(p), grain=noise(gl_FragCoord.xy);
    float t=f/30.;
    vec2 area=vec2(mobile?.248:1.,1.);
    vec2 paperUV=vec2(mobile?.72:.5,.5)+(uv-.5)*area*(.81+.13*S(70.,135.,f));
    vec3 stock=texture(paper,paperUV).rgb;
    float dusk=S(102.,161.,f);
    vec2 nUV=.5+(uv-.5)*(.74+.255*S(68.,186.,f));
    vec3 hills=texture(night,nUV).rgb;
    float fog=fibre(p*vec2(4.,12.)-vec2(t*.43,.0));
    float tooth=fibre(p*vec2(63.,129.));
    float radius=l+.004*(tooth-.5);
    vec3 col=black;
    if(f<36.){
        // First glancing light at the edge of a monumental engraved ring.
        float fall=1.-pow(1.-f/36.,2.5);
        vec2 shift=vec2(-.13,.76-.32*fall);
        vec3 relief=texture(night,.5+turn(-.12+.067*fall)*(uv-.5)*(.52+.29*fall)+vec2(.076,.05)).rgb;
        col=relief*vec3(1.34,1.19,1.1)+vec3(.025,.019,.012)*fog;
        col=dial(col,p+shift,.32+.26*fall,.65-.25*fall,-.53+.39*fall,2.7-1.19*fall,f);
        col+=brass*.28*line(p.x+p.y*.46+1.2-f*.055,.085)*(.15+lum(col));
    }else if(f<96.){
        float lift=S(36.,71.,f);
        vec2 loc=vec2(mobile?.198:.241,.484)+turn(.09*(1.-lift))*(uv-.5)*area*(.35+.123*lift);
        float pigment=lum(texture(paper,loc).rgb);
        vec3 vermilion=red*(.51+.64*pigment+.12*tooth)+vec3(.08,.038,.019);
        vermilion*=.24+.76*S(.17,.68,pigment);
        float sun=1.-S(.31,.313,radius);
        vermilion=mix(vermilion,vec3(.121,.019,.008)*(.28+.72*pigment),sun*.94);
        vec3 print=ivory*(.26+.72*stock);
        print=mix(print,red*(.87+.15*tooth),1.-S(.33,.332,radius));
        vec3 engraving=vec3(.02,.018,.014)+brass*pow(abs(1.-lum(stock)),1.47)*1.44;
        vec3 crimson=dial(vermilion,p,-.54*t,.18+.42*(1.-lift),.47,1.13+.39*(1.-lift),f);
        col=crimson;
        if(f>=72.) col=page(crimson,print,p,normalize(vec2(-1.,-.19)),72.,gate);
        if(f>=81.) col=page(print,engraving,p,normalize(vec2(-.74,.67)),82.,gate);
        if(f>=90.) col=page(engraving,print,p,normalize(vec2(-.27,-1.)),89.,gate);
    }else{
        // Ink advances along the painted mountains, then reveals gilding.
        float washIn=S(.03,.48,dusk*1.71-.48*lum(stock)+.21*fog-.12);
        vec3 ground=mix(stock,1.19*hills,washIn);
        float sun=1.-S(.321,.324,radius);
        col=mix(ground,red*(.63+.14*tooth+.27*lum(ground)),sun*(.988-.97*S(134.,181.,f)));
        float rise=pow(1.-S(96.,147.,f),2.);
        float exit=S(157.,202.,f);
        float spin=1.16*rise-.0045*(f-96.)-1.11*exit;
        vec3 orbit=dial(col,p,spin,.11+rise*.83+exit*.88,-.54*rise+.17+.72*exit,1.+.94*rise+2.6*exit,f);
        col=mix(col,orbit,S(96.,109.,f)*(1.-S(178.,194.,f)));
        col+=brass*(.11+.25*lum(col))*(1.-sun)*line(p.x+.43*p.y+1.23-.042*(f-108.),.16);
        col=mix(col,hills,S(182.,197.,f));
    }
    float vignette=S(.32,.78,length((uv-.5)*vec2(1.,1.13)));
    col*=1.-.65*vignette;
    col*=.78+.28*fog+.075*grain;
    // Motions and page flips pass behind the stationary original signature.
    col*=mix(.57,1.,S(.12,.4,l));
    col=mix(col,black,S(191.,234.,f));
    float width=mobile?.64:.55;
    vec2 pos=p/(width*vec2(1.,347./413.))+.5;
    float mark=texture(ink,pos).r;
    float shadow=textureLod(ink,pos-vec2(.0,.004),4.).r;
    vec3 dye=mix(ivory,brass,.46*line(p.x-p.y-.17*sin(4.*t),.098));
    dye=mix(dye,vec3(195.,228.,29.)/255.,S(191.,220.,f));
    col=mix(col*(1.-.67*shadow),dye,mark);
    result=vec4(col,1.);
}
