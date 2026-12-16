import React, { useRef } from 'react';
import { Youtube } from 'lucide-react';
import { DialogClose, DismissibleDialog } from './ui';
import { description } from './PosturePlanner';
import { tutorial } from './postureHelp';
import type { Step } from './postureModel';

type Guide = [label: string, setup: string, movement: string, breath: string, caution: string];
export const guides = new Map<string, Guide>([
  ['Chin Tuck', ['Çeneyi geri çekme', 'Dik otur, gözlerin karşıya baksın.', 'Başını yatay olarak geriye kaydır. Enseyi uzat, sonra gevşe.', 'Geri çekerken ver, dönerken al.', 'Çeneyi göğse indirme veya elinle itme. Başın dönerse dur.']],
  ['Supine Chin Tuck', ['Yatarak çene çekme', 'Dizler bükülü sırtüstü yat, başını ince bir havluyla destekle.', 'Hafifçe gıdı oluştur. Enseyi uzatıp yavaşça bırak.', 'Çeneyi çekerken ver, bırakırken al.', 'Başını kaldırma veya yere bastırma. Boynunu zorlamadan küçük bir açı kullan.']],
  ['Wall Slide', ['Duvarda kol kaydırma', 'Duvara dön, ön kollarını omuz genişliğinde duvara daya.', 'Ön kollarını yukarı kaydır. Rahat sınırında durup yavaşça indir.', 'Yükselirken ver, inerken al.', 'Belini çukurlaştırma. Omuzda sıkışma hissedersen daha alçakta kal.']],
  ['Cat Cow', ['Kedi ve inek', 'Eller omuzların, dizler kalçaların altında dört ayak dur.', 'Sırtını tavana doğru yuvarla. Sonra göğsünü öne açıp omurganı yumuşakça çukurlaştır.', 'Yuvarlarken ver, açılırken al.', 'Boynunu geriye atma. Dizlerin hassassa altına minder koy.']],
  ['Dead Bug', ['Karşı kol ve bacak uzatma', 'Sırtüstü yat. Kollar yukarıda, kalça ve dizler dik açıda olsun.', 'Belini sabit tut. Belirtilen taraftaki bacağı ve zıt kolu uzat, kontrollü dön.', 'Uzatırken ver, toplarken al.', 'Belin kalkarsa uzanma mesafesini azalt. Bacağını yere indirmeye zorlama.']],
  ['Glute Bridge', ['Kalça köprüsü', 'Sırtüstü yat, dizleri bük, ayakları kalça genişliğinde yere bas.', 'Topuklardan güç al. Kalçanı omuzdan dize bir çizgi oluşturana kadar kaldır ve indir.', 'Kaldırırken ver, indirirken al.', 'Belinden yükselme veya dizlerini içe çekme. Boynuna yük verme.']],
  ['Short Foot', ['Ayak kavsini etkinleştirme', 'Sandalyeye otur, çıplak ayaklarını düz zemine bas.', 'Topuk ve parmak köklerini yerde tut. Başparmak kökünü topuğa yaklaştırıp kavsi hafifçe yükselt ve koru.', 'Beklerken düzenli nefes alıp ver.', 'Parmaklarını kıvırma, ayağı dışa yatırma. Kramp olursa bırak.']],
  ['Single Leg Balance', ['Tek ayak dengesi', 'Kaymayan düz bir zeminde sağlam bir tezgâhın yanında dur.', 'Ağırlığını belirtilen ayağa aktar. Diğer ayağını biraz kaldır ve karşıda bir noktaya bak.', 'Dengeni korurken yavaşça alıp ver.', 'Dizini kilitleme. Sallanırsan desteği tut ve ayağını indir.']],
  ['Doorway Chest Stretch', ['Kapıda göğüs esnetme', 'Ön kollarını kapı pervazlarına daya, dirsekler omuzdan biraz aşağıda olsun.', 'Küçük bir adım at. Göğüste hafif gerilme hissedince bekle, sonra geri çık.', 'Öne giderken ver, beklerken doğal solumayı sürdür.', 'Belini bükme veya yaylanma. Omuzda batma olursa dur.']],
  ['Thoracic Extension', ['Üst sırtı açma', 'Sabit bir sandalyeye otur. Arkalık kürek kemiklerinin altına gelsin, ellerinle başını destekle.', 'Kaburgaları kontrollü tutarak üst sırtını arkalık üzerinden aç. Dik konuma dön.', 'Açılırken al, dönerken ver.', 'Başını çekme veya belinden geriye eğilme. Sert kenara yüklenme.']],
  ['Hip Flexor Stretch', ['Kalça önünü esnetme', 'Belirtilen dizini mindere koy, diğer ayağın önde düz bassın.', 'Arkadaki kalçanı sık, kuyruk sokumunu hafifçe içeri al. Gövden dikken biraz öne kay ve bekle.', 'Öne kayarken ver, beklerken rahatça nefes al.', 'Belini çukurlaştırma. Dizin rahatsız olursa dur ve destek kullan.']],
  ['Posterior Pelvic Tilt', ['Pelvisi geriye eğme', 'Dizler bükülü ve ayaklar yerde sırtüstü yat.', 'Alt karnını hafifçe sık. Leğen kemiğini kendine doğru yuvarlayarak bel boşluğunu azalt ve bırak.', 'Yuvarlarken ver, gevşerken al.', 'Kalçanı kaldırma. Belini zemine zorla bastırma.']],
  ['Clamshell', ['Yan yatışta diz açma', 'Belirtilen taraf üstte olacak şekilde yan yat. Dizleri bük, kalçaları üst üste tut.', 'Topuklarını bitişik tutarak üst dizini kaldır. Pelvis dönmeden dur ve dizini indir.', 'Açarken ver, kapatırken al.', 'Geriye devrilme. Kalçada sıkışma hissedersen açıyı küçült.']],
  ['Calf Stretch', ['Baldır esnetme', 'Ellerini duvara daya. Belirtilen ayağı geriye al, parmaklar ileri baksın.', 'Arkadaki topuğu yerde tut. Ön dizi büküp baldırda hafif gerilme hissedince bekle.', 'Öne eğilirken ver, beklerken düzenli solumayı sürdür.', 'Yaylanma veya arka ayağı dışa çevirme. Aşil bölgesinde ağrı olursa bırak.']],
  ['Toe Yoga', ['Ayak parmağı yogası', 'Otur ve iki ayağını çıplak olarak yere bas.', 'Diğer parmaklar yerdeyken başparmağı kaldır. Sonra başparmağı indirip diğerlerini kaldır. Bu bir tekrar.', 'Kaldırırken ver, indirirken al.', 'Ayak bileğini yana yatırma. Parmakları zorlamadan küçük hareketlerle başla.']],
]);

export function TutorialButton({ step }: { step: Step }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const guide = guides.get(step.name);
  return <>
    <button type="button" className="posture-help" aria-haspopup="dialog" onClick={() => {
      sheet.current?.showModal();
      navigator.vibrate?.(12);
    }}><Youtube size={20} aria-hidden/>Nasıl yapılır?</button>
    <DismissibleDialog ref={sheet} className="dialog posture-sheet" aria-label={step.name}>
      <div className="row between"><h2>{guide?.[0] ?? step.name}</h2>
        <DialogClose onClick={() => sheet.current?.close()}/></div>
      <small>{step.name} · {description(step)}</small>
      {guide ? <dl>{['Başlangıç', 'Hareket', 'Nefes', 'Dikkat'].map((title, i) =>
        <div key={title}><dt>{title}</dt><dd>{guide[i + 1]}</dd></div>)}</dl> : <p>{step.instructions}</p>}
      {step.note && <p>{step.note}</p>}
      <p>Ağrı, uyuşma veya baş dönmesi hissedersen dur.</p>
      <a className="posture-help" target="_blank" rel="noopener noreferrer" href={tutorial(step.name)}>
        <Youtube size={20} aria-hidden/>YouTube’da ara
      </a>
    </DismissibleDialog>
  </>;
}
