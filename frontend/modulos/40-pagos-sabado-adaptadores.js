/* Único coordinador de revisión; no contiene cálculos monetarios. */
if(window.PLATINUM_PAGOS_SABADO)window.PLATINUM_PAGOS_SABADO.configure({
 context:()=>({sb,obra:OBRA,empresaNombre:OBRA?razonSocialEmpresa(empresaDeObra(OBRA)):''}),
 $,esc,money,table:ctrlTabla,modal:modal2,close:closeModal2,toast,week:()=>window.PLATINUM_CONCILIADOR?.semanaPago?.()??semObra(),
 reload:async id=>{if(OBRA?.id===id)await loadObraData(id);},
 openCierre:id=>window.PLATINUM_FLOWS?.abrirCierre(id),
 onChange:()=>{if($('pg-out')&&PAGOIMP)pgRender();},
 // Sábado 12:00: revisión del lote. Desde el jueves 00:00 (servidor, CDMX): prerregistro de quien cobrará por cheque.
 banner:d=>{const e=$('pago-sabado-aviso');if(!e)return;const sem=Number(d?.semana);e.hidden=!d||d.error||!(d.habilitado||d.prerregistro_abierto);if(e.hidden)return;
  e.innerHTML=d.habilitado?`<span>💳 ${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem} · revisión de pagos disponible. Un pendiente no crea cheque sin confirmar.</span> <button class="btn" onclick="PLATINUM_PAGOS_SABADO.abrir(${sem})">Revisar pagos</button>`
   :`<span>🧾 ${typeof periodoBreve==='function'?periodoBreve(sem):'S'+sem} · prerregistro disponible: marca a quien cobrará por cheque. No crea cheques; el lote se confirma el sábado 12:00.</span> <button class="btn" onclick="PLATINUM_PAGOS_SABADO.prerregistro(${sem})">Prerregistrar</button>`;}
});
