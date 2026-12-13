import { useEffect, useRef } from "react";
import type { Mode } from "./protocol";

const finishes = {study:0xf5d089, family:0xff985d, meet:0xb8dbff, watch:0xea836d};

export function Pendant({mode}:{mode:Mode}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const selection = useRef(mode);
  useEffect(()=>{ selection.current = mode },[mode]);

  useEffect(()=>{
    const node = canvas.current!;
    const hero = node.closest("section")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let cancelled = false;
    let dispose = ()=>{};
    async function setup(){
      if(motion.matches || !window.WebGL2RenderingContext) return;
      const T = await import("three");
      if(cancelled) return;
      const context = node.getContext("webgl2",{alpha:true, antialias:true});
      if(!context) return;
      const renderer = new T.WebGLRenderer({canvas:node,context,alpha:true,antialias:true});
      renderer.setSize(420,420,false);
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(36,1,.1,50);
      camera.position.z=7;
      const fixture = new T.Group();
      fixture.position.y=2.4;
      scene.add(fixture);
      const brass = new T.MeshStandardMaterial({color:0xd09853, metalness:.56,roughness:.32});
      const glass = new T.MeshStandardMaterial({color:0xfff4d3,emissive:finishes[selection.current],emissiveIntensity:.94});
      const target = new T.Color();
      const cable = new T.Mesh(new T.CylinderGeometry(.014,.014,1.72),brass);
      cable.position.y=-.86;
      fixture.add(cable);
      const globe = new T.Mesh(new T.SphereGeometry(.42,40,28),glass);
      globe.position.y=-2.12;
      fixture.add(globe);
      const orbit = new T.Group();
      orbit.position.y=globe.position.y;
      fixture.add(orbit);
      for(const [radius,angle] of [[.85,.62],[1.1,-.68]]){
        const ring=new T.Mesh(new T.TorusGeometry(radius,.028,12,96),brass);
        ring.rotation.set(.27,angle,.32);
        orbit.add(ring);
      }
      const key=new T.DirectionalLight(0xfff2cb,3.2);
      key.position.set(2,4,3);
      scene.add(key,new T.HemisphereLight(0xffecd1,0x966c50,1.6));
      const mixer = new T.AnimationMixer(orbit);
      function swing(name:string,angle:number){
        const track=new T.NumberKeyframeTrack(".rotation[y]",[0,2,4,6,8],[0,angle,0,-angle,0],T.InterpolateSmooth);
        return mixer.clipAction(new T.AnimationClip(name,8,[track]));
      }
      const idle=swing("rest",.22).play(), active=swing("hover",.83);
      let x=0, y=0, frame=0, previous=0, visible=false;
      function move(e:PointerEvent){
        const box=hero.getBoundingClientRect();
        x=(e.clientX-box.left)/box.width-.5;
        y=(e.clientY-box.top)/box.height-.5;
      }
      function enter(){active.reset().play().crossFadeFrom(idle,.55,false)}
      function leave(){x=y=0;idle.reset().play().crossFadeFrom(active,.7,false)}
      function render(now:number){
        frame=requestAnimationFrame(render);
        if(now-previous<32)return;
        const dt=Math.min(.08,(now-previous)/1000);
        previous=now;
        mixer.update(dt);
        fixture.rotation.z=T.MathUtils.damp(fixture.rotation.z,x*.25,4,dt);
        orbit.rotation.x=T.MathUtils.damp(orbit.rotation.x,y,4,dt);
        glass.emissive.lerp(target.setHex(finishes[selection.current]),1-Math.exp(-5*dt));
        renderer.render(scene,camera);
      }
      function refresh(){
        cancelAnimationFrame(frame);
        node.hidden=motion.matches;
        if(visible&&!motion.matches&&!document.hidden) frame=requestAnimationFrame(render);
      }
      const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()});
      observer.observe(node);
      hero.addEventListener("pointermove",move);
      hero.addEventListener("pointerenter",enter);
      hero.addEventListener("pointerleave",leave);
      document.addEventListener("visibilitychange",refresh);
      motion.addEventListener("change",refresh);
      dispose=()=>{
        observer.disconnect();
        cancelAnimationFrame(frame);
        hero.removeEventListener("pointermove",move);
        hero.removeEventListener("pointerenter",enter);
        hero.removeEventListener("pointerleave",leave);
        document.removeEventListener("visibilitychange",refresh);
        motion.removeEventListener("change",refresh);
        mixer.stopAllAction();
        scene.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
        brass.dispose();glass.dispose();renderer.dispose();
      };
    }
    void setup().catch(()=>{node.hidden=true});
    return ()=>{cancelled=true;dispose()};
  },[]);
  return <canvas ref={canvas} aria-hidden="true" className="bb-pendant"/>;
}
