import {lazy, Suspense} from "react"

const CourseRoom=lazy(()=>import("./CourseRoom"))

export function Learn({uid}:{uid:number}){
 return <Suspense fallback={<div className="page-content" role="status">Opening your lessons…</div>}>
   <CourseRoom key={uid} uid={uid}/>
 </Suspense>
}
