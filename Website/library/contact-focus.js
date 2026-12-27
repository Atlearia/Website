import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';

// Use the shared renderer's depth to soften the distant room. Keep every
// surface of the lectern sharp, even at the edge against a bright lamp.
export function createContactFocus(camera){
  const pass=new ShaderPass({
    name:'Writing desk · depth of field',
    uniforms:{
      tDiffuse:{value:null},tDepth:{value:null},amount:{value:0},distanceToPage:{value:1},
      nearPlane:{value:camera.near},farPlane:{value:camera.far}
    },
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D tDiffuse,tDepth;
      uniform float amount,distanceToPage,nearPlane,farPlane;
      float depthAt(vec2 uv){
        float z=texture2D(tDepth,uv).r;
        return nearPlane*farPlane/(farPlane-z*(farPlane-nearPlane));
      }
      void main(){
        float difference=depthAt(coord)-distanceToPage;
        float blur=smoothstep(.15,1.14,difference)*amount;
        vec3 color=texture2D(tDiffuse,coord).rgb;
        if(blur>.01){
          vec2 offset=vec2(1.,0.);
          float count=1.;
          vec2 radius=vec2(.014*float(textureSize(tDiffuse,0).y)/float(textureSize(tDiffuse,0).x),.014);
          for(int i=1;i<=26;i++){
            offset=mat2(-.73737,.67549,-.67549,-.73737)*offset;
            vec2 uv=coord+offset*radius*sqrt(float(i)/26.)*blur;
            float w=smoothstep(.14,.28,depthAt(uv)-distanceToPage);
            color+=w*texture2D(tDiffuse,uv).rgb;
            count+=w;
          }
          color*=mix(1.,.51,blur)/count;
        }
        float vignette=smoothstep(.27,.73,length(coord-.5));
        gl_FragColor=vec4(color*(1.-.39*amount*vignette),1.);
      }
    `
  });
  const render=pass.render.bind(pass);
  pass.render=(renderer,write,read,...args)=>{
    pass.uniforms.tDepth.value=read.depthTexture;
    render(renderer,write,read,...args);
  };
  pass.enabled=false;
  pass.focus=(amount,distance)=>{
    pass.enabled=amount>.001;
    pass.uniforms.amount.value=amount;
    pass.uniforms.distanceToPage.value=distance;
  };
  return pass;
}
