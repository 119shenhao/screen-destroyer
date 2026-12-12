// Screen-space material coordinates deliberately do not depend on the heat
// cell seed or local UV. Overlapping cells therefore paint identical pixels.
export const thermalMaterialGLSL=`
// Preserve the weave, heat wrinkles and torn folds in a common violet palette.
vec3 filmTint(vec3 film){
 float shade=dot(film,vec3(.30,.59,.11))-.33;
 return clamp(vec3(.215,.157,.345)+shade*vec3(.68,.56,.80),
              vec3(.095,.064,.185),vec3(.49,.40,.61));
}
vec3 burnedFilm(vec2 p){
 float warp=lcdNoise(p*.085+vec2(18.,4.)),broad=lcdNoise(p*.033);
 float phase=p.x*.32+p.y*.14+warp*5.+broad*3.2;
 float fold=sin(phase),crease=pow(.5+.5*sin(phase+1.05),13.);
 float ridge=pow(.5+.5*fold,6.);
 float grain=lcdHash(floor(p*2.2));
 vec3 c=mix(vec3(.28,.29,.30),vec3(.43,.44,.44),broad);
 c+=vec3(.055,.052,.045)*fold;
 c+=vec3(.12,.12,.105)*ridge-vec3(.09,.085,.075)*crease;
 c+=vec3(.025)*(grain-.5);
 float amber=smoothstep(.50,.87,lcdNoise(p*.064+vec2(5.,9.)));
 c=mix(c,vec3(.35,.26,.19),amber*.43);
 return filmTint(c);
}
vec3 burnedPCB(vec2 p,vec3 board){
 float soot=smoothstep(.22,.77,lcdNoise(p*.087+vec2(9.,6.)));
 float grain=lcdHash(floor(p*1.8));
 float copper=smoothstep(.16,.37,board.r-board.b)*smoothstep(.13,.37,board.r);
 vec3 charred=mix(vec3(.075,.055,.039),vec3(.19,.135,.079),soot);
 vec3 c=mix(board*vec3(.69,.62,.52),charred,.30+.38*soot);
 c=mix(c,board*vec3(.94,.68,.40),copper*.66);
 return clamp(c+vec3(.022)*(grain-.5),vec3(.035),vec3(.78));
}
vec3 tornFilm(vec2 p){
 float cloud=lcdNoise(p*.055+vec2(6.,11.)),warp=lcdNoise(p*.11);
 float a=p.x*.17+p.y*.41+warp*3.8;
 float crease=pow(.5+.5*sin(a),18.);
 float ridge=pow(.5+.5*sin(a+.58),12.);
 vec3 base=mix(vec3(.25,.275,.30),vec3(.37,.395,.42),cloud);
 base+=vec3(.10,.105,.11)*ridge-vec3(.085,.09,.095)*crease;
 base+=vec3(.026)*(lcdHash(floor(p*2.3))-.5);
 return filmTint(base);
}
vec3 scorchedRim(vec2 p,vec3 tint){
 float char=lcdNoise(p*.19+vec2(2.,5.)),grain=lcdHash(floor(p*2.3));
 return clamp(tint*(.76+.43*char)+vec3(.025)*(grain-.5),vec3(.025),vec3(.8));
}
`;
