const format = (n:number) => n.toLocaleString('tr-TR',{maximumFractionDigits:2});
const invalid = () => { throw new Error('Alanlara geçerli değerler gir.'); };

export const extras = [
  ['Plaka dağılımı','Barın her bir tarafı','Hedef (kg)','Bar (kg)'],
  ['Hacim','Toplam kaldırılan ağırlık','Ağırlık (kg)','Tekrar','Set sayısı'],
  ['1RM yüzdeleri','%50–95 çalışma ağırlıkları','Maksimum (kg)'],
  ['Isınma','Kademeli hazırlık setleri','Çalışma ağırlığı (kg)'],
  ['Göreceli güç','Kaldırılan ağırlık / vücut ağırlığı','Kaldırılan (kg)','Vücut ağırlığı (kg)'],
  ['Koşu temposu','Kilometre başına süre','Mesafe (km)','Dakika','Saniye'],
  ['Yağsız kütle','Yağ hariç vücut ağırlığı','Vücut ağırlığı (kg)','Yağ oranı (%)'],
  ['Bel / boy','Bel çevresinin boya oranı','Bel (cm)','Boy (cm)'],
];

export function calculateExtra(index:number, inputs:number[]):string[] {
  if (!extras[index] || inputs.length!==extras[index].length-2 ||
    inputs.some((v,i)=>!Number.isFinite(v) || v>10000 || v<0 || (!v && !(index===5 && i>0)))) return invalid();
  const [a,b,c]=inputs;
  switch(index) {
    case 0: {
      if (a < b) throw new Error('Hedef ağırlık bar ağırlığından az olamaz.');
      const units=(a-b)/2.5;
      if (Math.abs(units-Math.round(units))>1e-7) throw new Error('Bu plakalarla barın üzerine 2,5 kg katlarında ağırlık eklenebilir.');
      let remaining=Math.round(units);
      if (!remaining) return ['Yalnızca bar'];
      return [25,20,15,10,5,2.5,1.25].flatMap(kg=>{
        const size=kg/1.25;
        const count=Math.floor(remaining/size);
        remaining%=size;
        return count ? [count+' × '+format(kg)+' kg'] : [];
      });
    }
    case 1:
      if (!Number.isInteger(b) || !Number.isInteger(c)) return invalid();
      return [format(a*b*c)+' kg'];
    case 2:
      return Array.from({length:10},(_,i)=>50+i*5).map(n=>'%'+n+' · '+format(a*n/100)+' kg');
    case 3:
      return [40,60,80].map((n,i)=>'%'+n+' · '+format(a*n/100)+' kg × '+[10,6,3][i]);
    case 4: return [format(a/b)+' × vücut ağırlığı'];
    case 5: {
      if (![b,c].every(Number.isInteger) || c>=60 || !(b+c)) return invalid();
      const seconds=Math.round((b*60+c)/a);
      if (!Number.isSafeInteger(seconds) || seconds<=0) return invalid();
      return [Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' dk/km'];
    }
    case 6:
      if (b>=100) return invalid();
      return [format(a*(1-b/100))+' kg'];
    case 7: return [format(a/b)];
    default: return invalid();
  }
}
