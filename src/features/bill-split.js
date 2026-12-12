export function splitBill(totalValue,peopleValue='1',tipValue='0') {
  const total=Number(totalValue), people=Number(peopleValue), tip=Number(tipValue);
  if(!Number.isFinite(total)||total<0||!Number.isInteger(people)||people<1||people>1000||!Number.isFinite(tip)||tip<0||tip>100) throw new Error('Usage: /split total people tipPercent');
  const tipAmount=total*tip/100, payable=total+tipAmount;
  return {total,people,tipPercent:tip,tipAmount,payable,perPerson:payable/people};
}
