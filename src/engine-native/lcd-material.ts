// Shared damaged-display appearance in the LCD base and retained material pass.
// A dead display remains visibly colored, unlike the empty black through-hole.
// Stable spatial noise, band-limited pixel structure and sparse damaged columns.
// No texture, animation, render target or extra pass.
export const lcdMaterialGLSL=`
float lcdHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float lcdNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lcdHash(i),lcdHash(i+vec2(1.,0.)),f.x),mix(lcdHash(i+vec2(0.,1.)),lcdHash(i+vec2(1.,1.)),f.x),f.y);}
vec3 damagedLCD(vec2 p,vec3 stain){
 // Irregular low-frequency ink clouds, not a flat black fill or luminous neon.
 float bleed=lcdNoise(p*.060+vec2(11.3,3.7));
 float pockets=lcdNoise(p*.137+vec2(5.7,19.1));
 float flow=smoothstep(.20,.80,bleed+.14*(pockets-.5));
 vec3 purple=vec3(.235,.135,.315),blue=vec3(.155,.205,.355);
 vec3 base=mix(purple,blue,flow);
 base+=vec3(.10,.058,.094)*smoothstep(.38,.88,pockets);
 base+=vec3(.035,.023,.047)*sin(p.x*.052+p.y*.031);
 // A dark pool and a narrow violet fringe follow the same irregular contour.
 // Screen coordinates let adjacent cuts join without a seam or a per-hit ring.
 float dye=.36*bleed+.64*pockets;
 float width=clamp(fwidth(dye)*.65,.018,.065);
 float pool=smoothstep(.50-width,.50+width,dye);
 float fringe=1.-smoothstep(.015,.046+width,abs(dye-.46));
 base=mix(base,vec3(.091,.058,.183)+vec3(.045,.021,.065)*flow,pool*.84);
 base+=vec3(.075,.033,.092)*fringe;
 // A small material-specific tint preserves burned, frozen and corroded character.
 base+=clamp(stain-vec3(.09,.085,.12),vec3(-.07),vec3(.15))*.18;
 // Visible but restrained RGB subpixel structure. Fade the pattern at Nyquist
 // instead of producing moire on low-resolution phones.
 vec2 foot=max(fwidth(p),vec2(.001));
 float px=p.x*1.5,py=p.y*1.35;
 float detail=(1.-smoothstep(.35,.85,foot.x*1.5))*(1.-smoothstep(.35,.85,foot.y*1.35));
 float grid=(.5+.5*cos(px*6.2831853))*(.5+.5*cos(py*6.2831853));
 float channel=fract(px/3.);
 vec3 sub=channel<.333?vec3(.025,-.009,-.007):channel<.666?vec3(-.009,.022,-.007):vec3(-.007,-.009,.032);
 base+=detail*(sub+vec3(.018)*(grid-.5));
 // Occasional narrow vertical bands and dim horizontal scan damage.
 float col=floor(p.x*.55),fault=lcdHash(vec2(col,41.7));
 float band=1.-smoothstep(.08,.25+foot.x*.27,abs(fract(p.x*.55)-.5));
 float broken=smoothstep(.23,.55,lcdNoise(vec2(col*.7,p.y*.039)));
 vec3 lineColor=mix(vec3(.51,.32,.58),vec3(.27,.46,.64),lcdHash(vec2(col,9.2)));
 base=mix(base,lineColor,band*step(.94,fault)*broken*.48);
 float scan=step(.975,lcdHash(vec2(floor(p.y*.65),73.1)))*(1.-smoothstep(.10,.35,abs(fract(p.y*.65)-.5)));
 base+=vec3(.041,.033,.06)*scan;
 // Keep every core distinctly brighter and more chromatic than pure black.
 return clamp(base,vec3(.115,.085,.205),vec3(.54,.49,.67));
}
`;
