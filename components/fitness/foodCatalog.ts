// Approximate reference values per 100 g edible portion, not brand-specific measurements.
export type Food = {name:string; aliases:string; kcal:number; protein:number; carbs:number; fat:number};
const food=(name:string,aliases:string,kcal:number,protein:number,carbs:number,fat:number):Food=>({name,aliases,kcal,protein,carbs,fat});
export const foods:Food[]=[
food('Yumurta, haşlanmış','egg',155,12.6,1.1,10.6),
food('Tavuk göğsü, pişmiş','chicken izgara',165,31,0,3.6),
food('Tavuk göğsü, çiğ','chicken raw',120,22.5,0,2.6),
food('Pirinç, pişmiş (yağsız)','pilav rice',130,2.7,28.2,.3),
food('Pirinç, kuru','rice cig',365,7.1,80,.7),
food('Bulgur, pişmiş','bulgur',83,3.1,18.6,.2),
food('Bulgur, kuru','bulgur',342,12.3,75.9,1.3),
food('Makarna, pişmiş','pasta',158,5.8,30.9,.9),
food('Makarna, kuru','pasta',371,13,74.7,1.5),
food('Yulaf ezmesi, kuru','oats',389,16.9,66.3,6.9),
food('Yoğurt, sade tam yağlı','yogurt',61,3.5,4.7,3.3),
food('Süt, tam yağlı','milk',61,3.2,4.8,3.3),
food('Süt, az yağlı (%1)','milk',42,3.4,5,1),
food('Elma, çiğ','apple',52,.3,13.8,.2),
food('Muz, çiğ','banana',89,1.1,22.8,.3),
food('Portakal, çiğ','orange',47,.9,11.8,.1),
food('Patates, haşlanmış','potato',87,1.9,20.1,.1),
food('Domates, çiğ','tomato',18,.9,3.9,.2),
food('Salatalık, çiğ','cucumber',15,.7,3.6,.1),
food('Havuç, çiğ','carrot',41,.9,9.6,.2),
food('Brokoli, haşlanmış','broccoli',35,2.4,7.2,.4),
food('Mercimek, haşlanmış','lentil',116,9,20.1,.4),
food('Nohut, haşlanmış','chickpea',164,8.9,27.4,2.6),
food('Kuru fasulye, haşlanmış','bean',127,8.7,22.8,.5),
food('Ton balığı, suda süzülmüş','tuna',116,25.5,0,.8),
food('Somon, pişmiş','salmon',206,22.1,0,12.4),
food('Dana kıyma (%10 yağ), çiğ','beef',176,20,0,10),
food('Beyaz ekmek','bread',265,9,49,3.2),
food('Tam buğday ekmeği','bread',247,13,41,3.4),
food('Zeytinyağı','olive oil',884,0,0,100),
food('Tereyağı','butter',717,.9,.1,81.1),
food('Badem, çiğ','almond',579,21.2,21.6,49.9),
food('Ceviz, çiğ','walnut',654,15.2,13.7,65.2),
food('Fıstık ezmesi, sade','peanut butter',588,25,20,50),
food('Avokado, çiğ','avocado',160,2,8.5,14.7),
food('Çilek, çiğ','strawberry',32,.7,7.7,.3),
food('Beyaz peynir (feta tipi)','cheese feta',264,14.2,4.1,21.3),
food('Lor benzeri cottage peynir (%4)','cottage cheese',98,11.1,3.4,4.3)
];
const normalize=(v:string)=>v.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
export function searchFoods(query:string){const terms=normalize(query.trim()).split(/\s+/).filter(Boolean);return foods.filter(f=>terms.every(t=>normalize(f.name+' '+f.aliases).includes(t)));}
export function portion(food:Food,grams:number){if(!Number.isFinite(grams)||grams<=0||grams>5000)return undefined;return {kcal:Math.round(food.kcal*grams/100),protein:Math.round(food.protein*grams/10)/10,carbs:Math.round(food.carbs*grams/10)/10,fat:Math.round(food.fat*grams/10)/10};}
