import React,{useEffect,useMemo,useState} from 'react';
import api from '../api/axios';
import {Button,FormField,Modal,Select} from './ui';
import Icon from './Icon';
import MeetingLocationMap from './MeetingLocationMap';
import './ui/meeting-form.css';

const localValue=(d,t)=>d&&t?`${d}T${t}`:'';
const splitLocal=(value)=>{const [date='',time='']=String(value||'').split('T');return {date,time}};
const localToday=()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`};
const nextLocalMinute=()=>{const next=new Date();next.setSeconds(0,0);next.setMinutes(next.getMinutes()+1);return `${String(next.getHours()).padStart(2,'0')}:${String(next.getMinutes()).padStart(2,'0')}`};
export default function MeetingForm({mode='project',project,projects=[],demand,data,onChange,onSubmit,onCancel,onProjectChange,loading=false,editing=false,ongoing=false,warning='',initialData,voletType,currentUser,defaultAddress}){
  const [requestData,setRequestData]=useState(initialData||{});
  const [dateWarning,setDateWarning]=useState('');
  const [hasAttemptedSubmit,setHasAttemptedSubmit]=useState(false);
  const [enterpriseAddress, setEnterpriseAddress] = useState(defaultAddress || currentUser?.adresseEntreprise || '');
  const [enterpriseNom, setEnterpriseNom] = useState(currentUser?.nomEntreprise || project?.nomEntreprise || '');

  useEffect(() => {
    if (!enterpriseAddress) {
      api.get('/auth/me').then(res => {
        if (res.data?.adresseEntreprise) setEnterpriseAddress(res.data.adresseEntreprise);
        if (res.data?.nomEntreprise) setEnterpriseNom(res.data.nomEntreprise);
      }).catch(() => {});
    }
  }, [enterpriseAddress]);

  useEffect(()=>{if(mode==='request')setRequestData(initialData||{})},[mode,initialData]);
  const isRequest=mode==='request';
  const isClient=mode==='client';
  const isPartner=mode==='partner';
  const value=isRequest?requestData:data;
  const update=(changes)=>isRequest?setRequestData(previous=>({...previous,...changes})):onChange({...value,...changes});

  const handleSelectPresentiel = () => {
    const fallbackAddr = enterpriseAddress || defaultAddress || currentUser?.adresseEntreprise || '';
    const fallbackNom = enterpriseNom || currentUser?.nomEntreprise || project?.nomEntreprise || "Siège de l'entreprise";
    let fallbackVille = value?.lieuVille || '';
    if (!fallbackVille && fallbackAddr) {
      const parts = fallbackAddr.split(',').map(s => s.trim());
      if (parts.length > 1) fallbackVille = parts[parts.length - 1];
    }
    update({
      type: 'PRESENTIEL',
      lienVisio: '',
      lieuNom: value?.lieuNom || fallbackNom,
      lieuAdresse: value?.lieuAdresse || fallbackAddr,
      lieuVille: fallbackVille,
      lieuLatitude: value?.lieuLatitude ?? null,
      lieuLongitude: value?.lieuLongitude ?? null,
    });
  };
  const volets=(project?.volets||[]).filter((volet)=>!voletType||volet.type===voletType);
  const selectedVolet=volets.find(v=>String(v.id)===String(value?.voletId))||null;
  const participantOptions=useMemo(()=>{
    const people=[];if(project?.clientId)people.push({id:project.clientId,label:project.clientNom||'Client'});
    (project?.managerIds||[]).forEach((id,index)=>people.push({id,label:project.managers?.[index]||project.managerNom||'Manager'}));
    if(project?.managerId&&!people.some(x=>String(x.id)===String(project.managerId)))people.push({id:project.managerId,label:project.managerNom||'Manager'});
    if(selectedVolet?.partenaireId)people.push({id:selectedVolet.partenaireId,label:selectedVolet.partenaireNom||'Partenaire'});
    return people.filter((person,index)=>person.id&&people.findIndex(p=>String(p.id)===String(person.id))===index);
  },[project,selectedVolet]);
  const startParts=mode==='project'?{date:value?.startDate||'',time:value?.startTime||''}:splitLocal(isClient||isPartner?value?.dateDebut:value?.start);
  const endParts=mode==='project'?{date:value?.endDate||'',time:value?.endTime||''}:splitLocal(isClient||isPartner?value?.dateFin:value?.end);
  const start=localValue(startParts.date,startParts.time);
  const end=localValue(endParts.date,endParts.time);
  const updateDateTime=(which,part,nextValue)=>{
    const isStart=which==='start';
    const current=isStart?startParts:endParts;
    let date=isStart?current.date:(part==='date'?nextValue:current.date);
    let time=isStart?current.time:(part==='time'?nextValue:current.time);
    let notice='';
    if(isStart){
      date=part==='date'?nextValue:current.date;
      time=part==='time'?nextValue:current.time;
      if(date===localToday()&&time&&time<nextLocalMinute()){
        time='';
        notice="L'heure choisie est déjà passée. Choisissez une heure ultérieure.";
      }
      const currentEnd=localValue(endParts.date,endParts.time);
      const nextStart=localValue(date,time);
      if(currentEnd&&nextStart&&new Date(currentEnd)<=new Date(nextStart)){
        update(mode==='project'?{startDate:date,startTime:time,endDate:'',endTime:''}:isClient||isPartner?{dateDebut:nextStart,dateFin:''}:{start:nextStart,end:''});
        notice="L'heure de fin a été effacée car elle précède le nouveau début.";
      }else{
        update(mode==='project'?{startDate:date,startTime:time}:isClient||isPartner?{dateDebut:nextStart}:{start:nextStart});
      }
    }else{
      if(part==='date')date=nextValue;
      if(date&&startParts.date&&date<startParts.date){date=startParts.date;notice="La date de fin ne peut pas précéder la date de début.";}
      if(date===startParts.date&&time&&startParts.time&&time<=startParts.time){time='';notice="L'heure de fin a été effacée : elle doit suivre l'heure de début.";}
      update(mode==='project'?{endDate:date,endTime:time}:isClient||isPartner?{dateFin:localValue(date,time)}:{end:localValue(date,time)});
    }
    setDateWarning(notice);
  };
  const now=new Date();const future=start&&new Date(start)>=now;
  const endValid=!end||new Date(end)>new Date(start);
  const urlValid=!value?.lienVisio||(()=>{try{return ['http:','https:'].includes(new URL(value.lienVisio).protocol)}catch{return false}})();
  const validationError=(isClient||isPartner)&&!value?.projetId?'Sélectionnez un projet.':mode==='project'&&!value?.voletId?'Sélectionnez le volet concerné.':!value?.titre?.trim()?'Le titre est obligatoire.':!start?'La date de début est obligatoire.':(!ongoing&&!future)?'La date de début doit être dans le futur.':!endValid?'La fin doit être postérieure au début.':value?.type==='EN_LIGNE'&&!value?.lienVisio?.trim()?'Le lien visio est obligatoire.':value?.type==='EN_LIGNE'&&!urlValid?'Saisissez une URL http ou https valide.':value?.type==='PRESENTIEL'&&(!value?.lieuNom?.trim()||!value?.lieuAdresse?.trim()||!value?.lieuVille?.trim())?'Renseignez le lieu, l’adresse et la ville.':'';
  const submit=(event)=>{event.preventDefault();setHasAttemptedSubmit(true);if(validationError)return;onSubmit?.(event,mode==='request'?value:undefined)};
  const footer=<><Button type="button" variant="secondary" onClick={onCancel}>Annuler</Button><Button type="submit" form="meeting-form" loading={loading}>{loading?'Planification…':editing?'Enregistrer':isClient?'Proposer la réunion':'Planifier la réunion'}</Button></>;
  return <Modal open title={isRequest?'Planifier une réunion pour la demande':isClient?'Proposer une réunion':editing?'Modifier la réunion':'Planifier une réunion'} onClose={onCancel} footer={footer} className="meeting-form-modal">
    <form id="meeting-form" noValidate onSubmit={submit} className="meeting-form">
      {hasAttemptedSubmit&&validationError&&<p className="meeting-form-error" role="alert"><Icon name="alertCircle" size={14}/>{validationError}</p>}{(dateWarning||warning)&&<p className="meeting-form-warning" role="status">{dateWarning||warning}</p>}
      {mode==='request'&&<div className="meeting-context"><strong>Demande #{demand?.id} — {demand?.titre}</strong><span>Client : {demand?.clientNom||'Client'}{demand?.clientEmail?` · ${demand.clientEmail}`:''}</span>{project&&<span>Projet : {project.nom||project.titre}</span>}</div>}
      {mode==='project'&&<FormField label="Projet"><input className="ui-field-control" readOnly value={project?.nom||''}/></FormField>}
      {(isClient||isPartner)&&<FormField label="Projet concerné"><Select required value={value?.projetId||''} onChange={event=>onProjectChange?.(event.target.value)}><option value="">Sélectionnez un projet…</option>{projects.map(p=><option key={p.id} value={p.id}>{p.code?`${p.code} — `:''}{p.nom||p.titre}</option>)}</Select></FormField>}
      {mode==='request'&&project&&<FormField label="Projet concerné"><input className="ui-field-control" readOnly value={project.nom||project.titre||''}/></FormField>}
      {mode==='request'&&!project&&<FormField label="Client demandeur"><input className="ui-field-control" readOnly value={`${demand?.clientNom||'Client'}${demand?.clientEmail?` — ${demand.clientEmail}`:''}`}/></FormField>}
      {mode==='project'?<FormField label="Volet concerné" help="Une réunion est rattachée à un seul volet."><Select required value={value?.voletId||''} onChange={e=>update({voletId:e.target.value,participantIds:[]})}><option value="">Sélectionner un volet</option>{volets.map(v=><option key={v.id} value={v.id}>{v.type==='CLIENT'?'Volet client':`Volet partenaire · ${v.partenaireNom||v.partenaireId}`}</option>)}</Select></FormField>:project?<FormField label="Volet concerné"><input className="ui-field-control" readOnly value="Volet client"/></FormField>:null}
      {isClient&&<FormField label="Participants" help="Les managers affectés au projet et vous-même seront invités automatiquement."><input className="ui-field-control" readOnly value="Managers du projet · Vous"/></FormField>}
      {isPartner&&<FormField label="Volet concerné"><input className="ui-field-control" readOnly value={`Volet partenaire${project?.volets?.find(v=>v.type==='PARTENAIRE')?.partenaireNom?` · ${project.volets.find(v=>v.type==='PARTENAIRE').partenaireNom}`:''}`}/></FormField>}
      <FormField label="Titre"><input className="ui-field-control" required value={value?.titre||''} onChange={e=>update({titre:e.target.value})}/></FormField>
      {mode==='project'&&<FormField label="Participants" help="Les participants proposés dépendent du volet choisi."><select className="ui-select" multiple size={Math.min(Math.max(participantOptions.length,2),5)} value={(value?.participantIds||[]).map(String)} onChange={e=>update({participantIds:Array.from(e.target.selectedOptions,o=>Number(o.value))})}>{participantOptions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></FormField>}
      {mode==='request'&&<FormField label="Participants"><input className="ui-field-control" readOnly value={`${demand?.clientNom||'Client'}${project?.managerNom?` · ${project.managerNom}`:''}`}/></FormField>}
      <div className="meeting-form-grid meeting-form-date-grid">
        <section className="meeting-form-time-card"><strong>Début de la réunion *</strong><FormField label="Date"><input className="ui-field-control" type="date" required min={localToday()} value={startParts.date} onChange={e=>updateDateTime('start','date',e.target.value)} disabled={ongoing}/></FormField><FormField label="Heure"><input className="ui-field-control" type="time" required step="60" min={startParts.date===localToday()?nextLocalMinute():undefined} value={startParts.time} onChange={e=>updateDateTime('start','time',e.target.value)} disabled={ongoing}/></FormField></section>
        <section className="meeting-form-time-card"><strong>Fin de la réunion (facultative)</strong><FormField label="Date"><input className="ui-field-control" type="date" min={startParts.date||localToday()} value={endParts.date} onChange={e=>updateDateTime('end','date',e.target.value)}/></FormField><FormField label="Heure"><input className="ui-field-control" type="time" step="60" min={endParts.date===startParts.date&&startParts.time?startParts.time:undefined} value={endParts.time} onChange={e=>updateDateTime('end','time',e.target.value)}/></FormField><small>Sans heure de fin, la durée par défaut est d'une heure.</small></section>
      </div>
      <fieldset className="meeting-form-format"><legend>Format de la réunion *</legend><label><input type="radio" name="meeting-format" checked={(value?.type||'EN_LIGNE')==='EN_LIGNE'} onChange={()=>update({type:'EN_LIGNE',lienVisio:value?.lienVisio||'',lieuNom:'',lieuAdresse:'',lieuVille:'',lieuComplement:'',lieuLatitude:null,lieuLongitude:null})}/>En ligne (Visio)</label><label><input type="radio" name="meeting-format" checked={value?.type==='PRESENTIEL'} onChange={handleSelectPresentiel}/>Présentiel</label></fieldset>
      {value?.type==='EN_LIGNE'?<FormField label="Lien visio"><input className="ui-field-control" type="url" required placeholder="https://…" value={value?.lienVisio||''} onChange={e=>update({lienVisio:e.target.value})}/></FormField>:<><FormField label="Lieu"><input className="ui-field-control" required value={value?.lieuNom||''} onChange={e=>update({lieuNom:e.target.value})}/></FormField><FormField label="Ville"><input className="ui-field-control" required value={value?.lieuVille||''} onChange={e=>update({lieuVille:e.target.value,lieuLatitude:null,lieuLongitude:null})}/></FormField><p className="meeting-location-guidance">Saisissez le lieu et la ville, puis cliquez sur « Rechercher le lieu » : l’adresse et le repère seront proposés automatiquement. Vous pourrez corriger l’adresse si nécessaire.</p><FormField label="Adresse"><input className="ui-field-control" required value={value?.lieuAdresse||''} onChange={e=>update({lieuAdresse:e.target.value,lieuLatitude:null,lieuLongitude:null})}/></FormField><MeetingLocationMap editable place={value?.lieuNom||''} address={value?.lieuAdresse||''} city={value?.lieuVille||''} latitude={value?.lieuLatitude} longitude={value?.lieuLongitude} onAddressChange={lieuAdresse=>update({lieuAdresse,lieuLatitude:null,lieuLongitude:null})} onCityChange={lieuVille=>update({lieuVille,lieuLatitude:null,lieuLongitude:null})} onPositionChange={({lat,lng})=>update({lieuLatitude:lat,lieuLongitude:lng})} onLocationSelect={({address,city,lat,lng})=>update({lieuAdresse:address||value?.lieuAdresse||'',lieuVille:city||value?.lieuVille||'',lieuLatitude:lat,lieuLongitude:lng})}/></>}
      {(mode==='project'||isClient||isPartner)&&<FormField label="Rappel"><Select value={value?.rappelMinutes||60} onChange={e=>update({rappelMinutes:Number(e.target.value)})}><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={60}>1 heure</option><option value={120}>2 heures</option><option value={1440}>24 heures</option></Select></FormField>}
      <FormField label="Ordre du jour / Précisions (optionnel)"><textarea className="ui-field-control" rows={3} placeholder="Points à aborder et ordre du jour…" value={value?.description||''} onChange={e=>update({description:e.target.value})}/></FormField>
    </form>
  </Modal>;
}
