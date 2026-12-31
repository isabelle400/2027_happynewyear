import {lazy,Suspense,useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowRight,ChevronRight,Volume2,VolumeX,UserRoundPlus, X,Clock3} from 'lucide-react'
import {initial,midnight,validProfile,type Profile} from './model'
import {inviteCode} from './link'
import {enableSound} from './fx'
import Credit from './Credit'
import './style.css'

const Wardrobe=lazy(()=>import('./Wardrobe'))
const Plaza=lazy(()=>import('./Plaza'))
const supplied=new URLSearchParams(location.search).get('join')?.toUpperCase()
function saved(){
 try{
   const p=JSON.parse(localStorage.getItem('village27.me')||'null')
   if(validProfile(p))return p as Profile
 }catch{}
 return {...initial,name:''}
}
function App(){
 const [profile,setProfile]=useState(saved)
 const [after,setAfter]=useState(Date.now()>=midnight)
 useEffect(()=>{const i=setInterval(()=>setAfter(Date.now()>=midnight),1000);return ()=>clearInterval(i)},[])
 const [mode,setMode]=useState<'start'|'wardrobe'|'village'>('start')
 const [sound,setSound]=useState(false)
 const [invite,showInvite]=useState(false)
 const [team,setTeam]=useState(supplied&&/^[A-Z0-9]{8}$/.test(supplied)?supplied:'')
 const [entry,setEntry]=useState('')
 const [error,setError]=useState('')
 const code=useRef(inviteCode())
 const toggle=()=>{
    enableSound(!sound);setSound(!sound)
 }
 const store=(p:Profile)=>{
   setProfile(p);try{localStorage.setItem('village27.me',JSON.stringify(p))}catch{}
 }
 useEffect(()=>{
   const timer=window.setTimeout(()=>{void import('./Wardrobe');void import('./Plaza')},800)
   return ()=>clearTimeout(timer)
 },[])
 const loading=<div className="load"><Clock3 size={56}/><p>마을에 불을 켜고 있어요</p></div>
 if(mode==='wardrobe')return <Suspense fallback={loading}><Wardrobe initial={profile} editing={false} onBack={()=>setMode('start')} onSave={p=>{store(p);setMode('village')}}/></Suspense>
 if(mode==='village')return <Suspense fallback={loading}><Plaza profile={profile} store={store} code={team||code.current} sound={sound} toggle={toggle} exit={()=>setMode('start')}/></Suspense>
 return <main className="intro">
    <div className="intro-bg"/><div className="flakes" aria-hidden/>
    <button aria-label={sound?'소리 끄기':'소리 켜기'} className="circle intro-mute" onClick={toggle}>{sound?<Volume2/>:<VolumeX/>}</button>
    <section className="invite">
      <div className="event-date"><img src="/clock.svg" alt=""/>2026. 12. 31 <ArrowRight/> 2027. 01. 01</div>
      <h1>열두시 마을</h1>
      <h2>{after?'2027년, 새해 복 많이 받으세요!':'올해의 마지막 눈길을 함께 걸어요.'}</h2>
      <p>{after?'마을을 뛰어다니는 붉은 양들을 만나보세요.':'한국 시간 밤 12시, 시계탑 위로 불꽃이 피어납니다.'}</p>
      <div className="launch">
        <button className="cta" onClick={()=>setMode('wardrobe')}>{profile.name?'내 캐릭터로 입장':'내 캐릭터 만들기'}<ChevronRight/></button>
        <button className="subpill" onClick={()=>{setEntry(team);setError('');showInvite(true)}}><UserRoundPlus/>{team?'모임 코드  '+team:'초대 코드로 만나기'}</button>
      </div>
    </section>
    <Credit/>
    {invite&&<div className="scrim" onKeyDown={e=>e.key==='Escape'&&showInvite(false)} onClick={e=>e.target===e.currentTarget&&showInvite(false)}>
      <form className="paper" onSubmit={e=>{
         e.preventDefault()
         const s=entry.trim().toUpperCase()
         if(!/^[A-Z0-9]{8}$/.test(s)){setError('영문과 숫자로 된 8자리 코드를 확인해 주세요.');return}
         setTeam(s);showInvite(false);setMode('wardrobe')
      }}>
        <button type="button" className="cross" onClick={()=>showInvite(false)} aria-label="닫기"><X/></button>
        <h2>초대 코드로 만나기</h2>
        <p>친구가 알려준 모임 코드 8자리를 입력해 주세요.</p>
        <input autoFocus className="code-input" value={entry} placeholder="모임 코드" aria-label="모임 코드" maxLength={8} onChange={e=>{setEntry(e.target.value.toUpperCase());setError('')}}/>
        {error&&<p role="alert">{error}</p>}
        <button className="cta">캐릭터 고르기 <ChevronRight/></button>
        {team&&<button type="button" className="plain" onClick={()=>{setTeam('');history.replaceState(null,'','/');showInvite(false)}}>모임에서 나가기</button>}
      </form>
    </div>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)
