/** AUD is always represented as integer cents. Credit is funded by the platform. */
export function totals(bill:number, percent:number, creditBalance=0, useCredit=false){
 if(!Number.isSafeInteger(bill)||bill<100||bill>1000000) throw new Error('Bill must be between $1 and $10,000.');
 if(!Number.isInteger(percent)||percent<1||percent>80) throw new Error('Discount must be 1–80%.');
 const discounted=Math.round(bill*(100-percent)/100);
 const credit=useCredit?Math.min(discounted,creditBalance):0;
 const paid=discounted-credit;
 const commission=Math.round(discounted*.1);
 return {subtotal:bill,discounted,credit,paid,commission,restaurantNet:discounted-commission,points:Math.floor(paid/100)};
}
export const money=(cents:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100);
