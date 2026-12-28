import { createPortal } from "react-dom"
import { useEffect, useRef } from 'react'

export function Terrain({ paused }: { paused: boolean }) {
  const cursor=useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const scene = canvas.parentElement!
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0, height = 0, frame = 0, last = 0, visible = true
    let x = .5, y = .5, aimX = .5, aimY = .5, hover = 0, target = 0
    const ring=cursor.current!
    let px=0, py=0, tx=0, ty=0
    // Fixed star positions keep the sky stable as the surface rotates.
    let seed = 781
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
    const stars = Array.from({length: 440}, () => [rand(), rand(), rand(), rand()])
    const sin = Math.sin, cos = Math.cos
    function draw() {
      const t = elapsed.current
      px+=(tx-px)*.35
      py+=(ty-py)*.35
      const speed=Math.min(Math.hypot(tx-px,ty-py)/110,1)
      ring.style.transform='translate3d('+px+'px,'+py+'px,0) translate(-50%,-50%) rotate('+Math.atan2(ty-py,tx-px)+'rad) scale('+(1+speed*.62)+','+(1-speed*.29)+')'

      x += (aimX - x) * .095
      y += (aimY - y) * .095
      hover += (target - hover) * .1
      scene.style.setProperty('--dx', (x - .5)*24+'px')
      scene.style.setProperty('--dy', (y - .5)*22+'px')
      ctx.clearRect(0,0,width,height)
      ctx.globalCompositeOperation = 'lighter'
      for(const [u,v,r,f] of stars) {
        ctx.fillStyle = f > .47 ? '#ff9876' : '#cfabff'
        ctx.globalAlpha = (.12+.6*r*r)*(.72+.28*sin(t+f*52))
        const sx = u*width+(x-.5)*r*32, sy = v*height+(y-.5)*r*27+8*sin(t*.35+f*40)
        ctx.fillRect(sx,sy,1.6*r+.4,1.6*r+.4)
        if(r>.98) {
          ctx.globalAlpha *= .5
          ctx.fillRect(sx-3,sy+.6,8,.7)
          ctx.fillRect(sx+.6,sy-3,.7,8)
        }
      }
      const gradient = ctx.createLinearGradient(0,0,width,0)
      for(const [i,c] of ['#5b4590','#794fd9','#cc67cc','#ff776d','#ff9966','#ff674a'].entries())
        gradient.addColorStop(i/5,c)
      ctx.strokeStyle = gradient
      ctx.fillStyle = gradient
      const rows=width<600?86:126, cols=Math.ceil(width/4)
      const plane = new Float32Array(cols+1)
      for(let i=0;i<=cols;i++) {
        const u=i/cols
        plane[i]=hover*Math.exp(-65*(u-x)**2)
      }
      // Project depth slices of a height field with a twisting crest.
      for(let j=0;j<=rows;j++){
        const depth=j/rows, z=depth-.5, scale=1/(1-.52*z)
        const phase=t*.48+z*3.3
        const fade=Math.pow(sin(depth*Math.PI),.68)
        const side=Math.sin(phase)*.027+(x-.5)*z*.15
        const points = new Path2D()
        const strand = new Path2D()
        for(let i=0;i<=cols;i++){
          const u=i/cols, p=(u-.55)/scale+.55+side
          const peak=Math.exp(-(((p-.736-.026*cos(phase))/.141)**2))
          const ripple=sin(14*p-1.7+z*2.8+t*.25)*.06+sin(22*p+3*z+phase)*.018
          const h=.645-.205*p+z*.48-(.294+.048*sin(phase))*peak+ripple
            +.082*sin(p*8+z*5+t*.34)+.13*z*cos(p*19-t*.4)
          const v=.53+(h-.53)*scale+(y-.5)*z*.14+plane[i]*(y-.5)*.18
          const px=u*width,py=v*height
          strand.lineTo(px,py)
          if((i+j)%2===0) {
            const size=.8+depth*1.3
            points.rect(px,py,size,size)
          }
        }
        ctx.globalAlpha=fade*(.15+.27*(.5+.5*cos(z*21+t*.42)))
        ctx.lineWidth=j%9===0?1.1:.55
        ctx.stroke(strand)
        ctx.globalAlpha=fade*(.45+.35*sin(z*31))
        ctx.fill(points)
      }
      // Slender luminous filaments sweep underneath the surface.
      for(let j=0;j<28;j++){
        const z=j/28
        ctx.beginPath()
        for(let i=0;i<=cols;i++){
          const u=i/cols
          const v=.65+.105*sin(8*u+z*.92+t*.23)+.12*cos(5*u+t*.27-z*1.2)+.048*z
            +plane[i]*(y-.5)*.15
          ctx.lineTo(u*width,v*height)
        }
        ctx.globalAlpha=.15*Math.sin(Math.PI*z)
        ctx.lineWidth=.7
        ctx.stroke()
      }
      ctx.globalAlpha=1
    }
    function animate(now:number) {
      if (!last || now-last>=32) {
        elapsed.current += last ? Math.min(now-last,65)/1000 : 0
        last=now
        draw()
      }
      frame=requestAnimationFrame(animate)
    }
    function start(){
      cancelAnimationFrame(frame)
      last=0
      ring.style.opacity='0'
      if(!visible || document.hidden)return
      if(paused || media.matches) draw()
      else frame=requestAnimationFrame(animate)
    }
    const resize=new ResizeObserver(()=>{
      const ratio=Math.min(devicePixelRatio,1.75)
      width=canvas.clientWidth
      height=canvas.clientHeight
      canvas.width=width*ratio
      canvas.height=height*ratio
      ctx.setTransform(ratio,0,0,ratio,0,0)
      start()
    })
    const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;start()})
    const move=(e:PointerEvent)=>{
      if(!visible || paused || media.matches || e.pointerType==='touch')return
      tx=e.clientX
      ty=e.clientY
      if(!target){px=tx;py=ty}
      ring.style.opacity=e.target instanceof Element && e.target.closest('a,button,dialog,summary')?'0':'1'
      const rect=canvas.getBoundingClientRect()
      aimX=Math.max(0,Math.min(1,(e.clientX-rect.left)/width))
      aimY=Math.max(0,Math.min(1,(e.clientY-rect.top)/height))
      target=1
    }
    const leave=()=>{ring.style.opacity="0";aimX=aimY=.5;target=0}
    resize.observe(canvas)
    intersection.observe(canvas)
    document.addEventListener('pointermove',move)
    document.addEventListener('pointerleave',leave)
    document.addEventListener('visibilitychange',start)
    media.addEventListener('change',start)
    return ()=>{
      cancelAnimationFrame(frame)
      resize.disconnect()
      intersection.disconnect()
      document.removeEventListener('pointermove',move)
      document.removeEventListener('pointerleave',leave)
      document.removeEventListener('visibilitychange',start)
      media.removeEventListener('change',start)
    }
  }, [paused])
  return <><canvas ref={ref} aria-hidden="true"/>{createPortal(<div className="dp-ring" ref={cursor} aria-hidden="true"/>, document.body)}</>
}
