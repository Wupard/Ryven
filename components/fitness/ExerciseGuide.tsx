import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Pause, Play, Film, Images, ExternalLink } from 'lucide-react';
import { englishName, guideFor, type CatalogItem } from './exerciseCatalog';
import { exerciseFocus } from './exerciseFocus';
import { DialogClose, DismissibleDialog } from './ui';
import { MuscleIcon } from './MuscleIcon';
import type { Guide } from './exerciseGuides';

const instructions: [RegExp,string][] = [
  [/reverse nordic/i,'Dizlerin üzerinde gövdenle uyluklarını aynı hizada tut. Kontrollü geriye eğilip başlangıca dön.'],
  [/nordic curl/i,'Ayak bileklerini sabitle. Kalçanı bükmeden öne eğilirken düşüşü arka bacaklarınla yavaşlat.'],
  [/rear delt row/i,'Dirseklerini iki yana açarak üst göğüs hizasına çek. Omuzlarını yukarı kaldırma.'],
  [/row/i,'Dirseğini geriye çek. Gövdeni savurmadan ağırlığı kontrollü biçimde geri bırak.'],
  [/straight arm pulldown/i,'Dirsek açını koruyarak barı uyluklarına doğru indir.'],
  [/pulldown/i,'Omuzlarını kulaklarından uzak tut. Dirseklerini aşağı çekip yavaşça geri dön.'],
  [/pull-up|chin-up/i,'Gövdeni sallamadan kendini yukarı çek ve kontrollü biçimde alçal.'],
  [/plank/i,'Gövdeni sabit tut. Kalçanı düşürmeden düzenli nefes al.'],
  [/rollout|ab wheel/i,'Karnını sık, belin çukurlaşmadan öne uzan ve başlangıca dön.'],
  [/crunch/i,'Boynundan çekmeden göğüs kafesi ile leğen kemiğini birbirine yaklaştır.'],
  [/lateral raise/i,'Dirseklerini hafif bükerek kollarını yana kaldır, omuzlarını silkmeden indir.'],
  [/fly|pec deck/i,'Dirsek açını sabit tut. Kollarını kontrollü bir yay boyunca hareket ettir.'],
  [/calf raise/i,'Topuklarını kaldır, üstte kısa süre dur ve yavaşça indir.'],
  [/squat|leg press|lunge/i,'Dizlerini ayaklarınla aynı doğrultuda tut. Kontrollü alçal ve ayağının tamamından güç al.'],
  [/deadlift|good morning|pull through/i,'Kalçanı geriye gönder. Omurganı sabit tutarak kalçanı yeniden öne getir.'],
  [/hip thrust|bridge|frog pump/i,'Kalçanı sıkarak yüksel. Üstte belini geriye bükmeden durakla.'],
  [/wrist/i,'Ön kolunu sabit tut. Bileğini rahat hareket aralığında yavaşça çalıştır.'],
  [/leg curl|seated curl/i,'Kalçanı sabit tutarak dizini bük ve ağırlığı kontrollü bırak.'],
  [/curl/i,'Dirseklerini sabit tut. Ağırlığı savurmadan kaldır ve yavaşça indir.'],
  [/triceps|pushdown|skull crusher/i,'Üst kolunu sabit tut. Dirseğini aç ve kontrollü biçimde geri dön.'],
  [/pallof/i,'Kollarını öne uzatırken kablonun gövdeni çevirmesine diren.'],
  [/leg extension/i,'Dizini kontrollü biçimde aç ve ağırlığı yavaşça indir.'],
  [/face pull/i,'İpi yüzüne doğru çek. Ellerin yüzünün iki yanında bitsin.'],
  [/press|push-up/i,'İtiş sırasında bileklerini sabit tut. Başlangıç pozisyonuna kontrollü dön.'],
];
const mediaRoot='https://raw.githubusercontent.com/hitmanrepo/open-exercise-illustrations/2786aefa4b36a08faeca8114e0d1eb0af3ef6732/images';
function Demo({guide,name}:{guide:Guide;name:string}) {
  const [video,setVideo]=useState(false);
  const [failed,setFailed]=useState(false);
  const [missing,setMissing]=useState(false);
  const [frame,setFrame]=useState(0);
  const [playing,setPlaying]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hold=guide.demo==='plank';
  useEffect(()=>{
    if(video || hold || !playing || missing)return;
    const timer=window.setInterval(()=>setFrame(i=>1-i),1450);
    return ()=>clearInterval(timer);
  },[video,playing,hold,missing]);
  const root=Capacitor.isNativePlatform() ? '/exercise-media' : mediaRoot;
  return <section className="guide-demo">
    {video ? <video controls autoPlay playsInline muted loop src={'https://wger.de/media/exercise-video/'+guide.video}
      onError={()=>{setVideo(false);setFailed(true);}}/> : !missing && <>
      <div className="guide-frames">{(hold?['hold']:['start','end']).map((pose,i)=>
        <img key={pose} hidden={i!==frame} alt={(guide.base||name)+' · '+(hold?'Duruş':i?'Bitiş':'Başlangıç')}
          src={root+'/'+guide.demo+'/'+pose+'.webp'} onError={()=>setMissing(true)}/>)}</div>
      {!hold && <div className="guide-controls">
        {['Başlangıç','Bitiş'].map((s,i)=><button type="button" key={s} aria-pressed={frame===i}
          onClick={()=>{setPlaying(false);setFrame(i);}}>{s}</button>)}
        <button type="button" aria-label={playing?'Duraklat':'Oynat'} onClick={()=>setPlaying(!playing)}>
          {playing?<Pause size={16}/>:<Play size={16}/>}</button>
      </div>}
    </>}
    {video ? <small>© {guide.author} · <a href={'https://wger.de/media/exercise-video/'+guide.video} target="_blank" rel="noreferrer">wger</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></small> :
      <small>{missing?'Çizim yüklenemedi.':(guide.base?'Temel hareket örneği · '+guide.base+' · ':'')+'Temsili yapay zekâ çizimi'}</small>}
    {guide.video && <button type="button" className="guide-switch" onClick={()=>{setVideo(!video);setFailed(false);}}>
      {video?<><Images size={17}/>Çizime dön</>:<><Film size={17}/>{failed?'Videoyu tekrar dene':'Uygulama videosunu izle'}</>}</button>}
    {failed && <small>Video açılamadı. İnternet bağlantını kontrol et.</small>}
  </section>;
}
export function ExerciseGuide({item,close}:{item:CatalogItem;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{dialog.current?.showModal();},[]);
  const name=englishName(item.name), guide=guideFor(item.name);
  const focus=exerciseFocus(item.group,name);
  const score=guide?.effort;
  const cue=instructions.find(([re])=>re.test(name))?.[1];
  return <DismissibleDialog ref={dialog} className="dialog exercise-guide" aria-label="Hareket ayrıntıları" onClose={close}>
    <header><div><h2>{name}</h2><p>{guide?.tr || 'Kişisel hareket'}</p></div><DialogClose onClick={close}/></header>
    {guide && <Demo guide={guide} name={name}/>}
    <div className="guide-target"><span className="catalog-muscle"><MuscleIcon muscle={focus}/></span>
      <div><small>Çalışan kaslar</small><strong>{focus}</strong></div></div>
    <p>{cue || (guide?'Hareket boyunca '+focus.toLocaleLowerCase('tr')+' bölgesine odaklan. Kontrollü bir tempoda çalış.':'Bu hareket için doğrulanmış gösterim veya yorgunluk tahmini yok.')}</p>
    {score && <div className="guide-effort" data-level={score<=3?'low':score<=6?'medium':'high'}>
      <div><strong>Tahmini yorgunluk</strong><b>{score<=3?'Düşük':score<=6?'Orta':'Yüksek'} · {score}/10</b></div>
      <div aria-hidden="true">{Array.from({length:10},(_,i)=><i key={i} data-on={i<score}/>)}</div>
      <small>Benzer eforla yapılan bir set için tahmin. Ağırlık, tekrar ve dinlenme süresi sonucu değiştirir.</small>
    </div>}
    <a className="guide-search" href={'https://www.youtube.com/results?search_query='+encodeURIComponent(name+' exercise proper form')} target="_blank" rel="noreferrer">YouTube’da hareketi ara <ExternalLink size={15}/></a>
  </DismissibleDialog>;
}
