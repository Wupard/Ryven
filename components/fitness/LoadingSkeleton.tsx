import React from 'react';
import './expressiveBatch.css';
export function LoadingSkeleton({screen}:{screen:string}) {
 const line=(kind='')=><div className={'eb-sk '+kind}/>;
 const row=(key:number)=><div className="eb-sk-card eb-row" key={key}>{line('circle')}<div className="eb-sk-grow">{line('title')}{line('medium')}</div></div>;
 const grid=<div className="eb-sk-grid">{[0,1,2].map(i=><div className="eb-sk-card" key={i}>{line('circle')}{line('title')}{line()}</div>)}</div>;
 const chart=<div className="eb-sk-card">{line('title')}<div className="eb-sk-chart">{[30,45,36,66,55,85,95].map((h,i)=><div className="eb-sk" key={i} style={{height:h+'%'}}/>)}</div></div>;
 return <section className="eb-screen eb-skeleton" role="status" aria-busy="true" aria-label="Kayıtlar yükleniyor"><span className="sr-only">Kayıtlar yükleniyor…</span>{line('title')}<div aria-hidden="true" className="eb-sk-card eb-sk-hero">{line('medium')}{line('big')}{line('short')}<div className="eb-sk-loader"/></div>{screen==='progress'?<>{chart}{chart}</>:<>{screen!=='workout'&&grid}{Array.from({length:screen==='workout'||screen==='posture'?4:3},(_,i)=>row(i))}</>}</section>;
}
