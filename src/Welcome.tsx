import {useEffect,useRef} from 'react'
import {ChevronRight,X} from 'lucide-react'
import Credit from './Credit'

const storageKey='village27.welcomed'
let seen=false
export function firstVisit(){
 if(seen)return false
 try{return localStorage.getItem(storageKey)!=='1'}catch{return true}
}

export default function Welcome({after,close}:{after:boolean,close:()=>void}){
 const card=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
   const el=card.current!
   el.showModal()
   return ()=>el.close()
 },[])
 const dismiss=()=>{
   seen=true
   try{localStorage.setItem(storageKey,'1')}catch{}
   close()
 }
 return <dialog className="welcome" ref={card} aria-labelledby="welcome-title" aria-describedby="welcome-description" onCancel={dismiss}>
   <div className="welcome-art" aria-hidden="true"/>
   <div className="welcome-body">
     <h2 id="welcome-title">열두시 마을에 오신 걸 환영해요!</h2>
     <p id="welcome-description">눈길을 걸으며 이웃과 이야기를 나눠요.<br/>
       {after?'마을 곳곳을 뛰어다니는 붉은 양을 찾아보세요!':'한국 시간 밤 12시엔 다 같이 새해를 맞아요!'}</p>
     <button className="cta" onClick={dismiss}>마을 둘러보기 <ChevronRight/></button>
     <Credit/>
   </div>
   <button className="cross" aria-label="안내 닫기" onClick={dismiss}><X size={19}/></button>
 </dialog>
}
