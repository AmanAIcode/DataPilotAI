import {useEffect,useRef} from "react"

type View={tab:"saved"|"file"|"postgres";page:string;menu:boolean;panel:boolean;focus:boolean;preview:string}
export function useWorkspaceBack(user:number,view:View,restore:(next:View)=>void){
 const previous=useRef<View|null>(null)
 const latest=useRef(restore)
 useEffect(()=>{latest.current=restore},[restore])
 useEffect(()=>{
   function pop(event:PopStateEvent){
     const next:View=event.state?.pilot===user?event.state.view:null
     if(!next)return
     previous.current=next
     latest.current(next)
   }
   window.addEventListener("popstate",pop)
   return ()=>window.removeEventListener("popstate",pop)
 },[user])
 useEffect(()=>{
   const old=previous.current
   if(JSON.stringify(old)===JSON.stringify(view))return
   const overlay=(v:View)=>Boolean(v.menu||v.panel||v.preview||v.focus)
   const state={pilot:user,view}
   if(!old)history.replaceState(state,"")
   else if((old.menu||old.tab!=="saved")&&old.page!==view.page)history.replaceState(state,"")
   else if(old.page!==view.page||(old.tab==="saved"&&view.tab!=="saved")||(!overlay(old)&&overlay(view)))history.pushState(state,"")
   else if(((old.tab!=="saved"&&view.tab==="saved")||(overlay(old)&&!overlay(view)))&&history.state?.pilot===user)history.back()
   else history.replaceState(state,"")
   previous.current=view
 },[user,view])
}
