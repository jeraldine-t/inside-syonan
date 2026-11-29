export function createCardLedger(){
  const balance=new Map([[1942,4],[1943,3],[1944,2],[1945,1]]);
  const count=year=>balance.get(year)??null;
  return {count,stamp(year){
    const value=count(year);
    if(!value)return {marked:false,left:value};
    balance.set(year,value-1);return {marked:true,left:value-1};
  }};
}
