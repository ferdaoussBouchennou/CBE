import React,{useEffect,useMemo,useState} from 'react';
import {Button,FormField,Modal,Select} from './ui';
import Icon from './Icon';
import './ui/meeting-form.css';

const localValue=(d,t)=>d&&t?`${d}T${t}`:'';
const splitLocal=(value)=>{const [date='',time='']=String(value||'').split('T');return {date,time}};
export default function MeetingForm({mode='project',project,demand,data,onChange,onSubmit,onCancel,loading=false,editing=false,ongoing=false,warning='',initialData}){
  const [requestData,setRequestData]=useState(initialData||{});
  useEffect(()=>{if(mode==='request')setRequestData(initialData||{})},[mode,initialData]);
  const value=mode==='project'?data:requestData;
  const update=(changes)=>mode==='project'?onChange({...value,...changes}):setRequestData(previous=>({...previous,...changes}));
  const volets=project?.volets||[];
  const selectedVolet=volets.find(v=>String(v.id)===String(value?.voletId))||null;
  const participantOptions=useMemo(()=>{
    const people=[];if(project?.clientId)people.push({id:project.clientId,label:project.clientNom||'Client'});
    (project?.managerIds||[]).forEach((id,index)=>people.push({id,label:project.managers?.[index]||project.managerNom||'Manager'}));
    if(project?.managerId&&!people.some(x=>String(x.id)===String(project.managerId)))people.push({id:project.managerId,label:project.managerNom||'Manager'});
    if(selectedVolet?.partenaireId)people.push({id:selectedVolet.partenaireId,label:selectedVolet.partenaireNom||'Partenaire'});
    return people.filter((person,index)=>person.id&&people.findIndex(p=>String(p.id)===String(person.id))===index);
  },[project,selectedVolet]);
  const start=mode==='project'?localValue(value?.startDate,value?.startTime):value?.start;
  const end=mode==='project'?localValue(value?.endDate,value?.endTime):value?.end;
  const now=new Date();const future=start&&new Date(start)>=now;
  const endValid=!end||new Date(end)>new Date(start);
  const urlValid=!value?.lienVisio||(()=>{try{return ['http:','https:'].includes(new URL(value.lienVisio).protocol)}catch{return false}})();
  const validationError=!value?.titre?.trim()?'Le titre est obligatoire.':!start?'La date de début est obligatoire.':(!ongoing&&!future)?'La date de début doit être dans le futur.':!endValid?'La fin doit être postérieure au début.':value?.type==='EN_LIGNE'&&!value?.lienVisio?.trim()?'Le lien visio est obligatoire.':value?.type==='EN_LIGNE'&&!urlValid?'Saisissez une URL http ou https valide.':value?.type==='PRESENTIEL'&&(!value?.lieuNom?.trim()||!value?.lieuAdresse?.trim()||!value?.lieuVille?.trim())?'Renseignez le lieu, l’adresse et la ville.':'';
  const submit=(event)=>{event.preventDefault();if(validationError)return;onSubmit?.(event,mode==='request'?value:undefined)};
  const footer=<><Button type="button" variant="secondary" onClick={onCancel}>Annuler</Button><Button type="submit" form="meeting-form" loading={loading}>{loading?'Planification…':editing?'Enregistrer':'Planifier la réunion'}</Button></>;
  return <Modal open title={mode==='request'?'Planifier une réunion pour la demande':editing?'Modifier la réunion':'Planifier une réunion'} onClose={onCancel} footer={footer} className="meeting-form-modal">
    <form id="meeting-form" onSubmit={submit} className="meeting-form">
      {mode==='request'&&<div className="meeting-context"><strong>Demande #{demand?.id} — {demand?.titre}</strong><span>Client : {demand?.clientNom||'Client'}{demand?.clientEmail?` · ${demand.clientEmail}`:''}</span>{project&&<span>Projet : {project.nom||project.titre}</span>}</div>}
      {mode==='project'&&<FormField label="Projet"><input className="ui-field-control" readOnly value={project?.nom||''}/></FormField>}
      {mode==='request'&&project&&<FormField label="Projet concerné"><input className="ui-field-control" readOnly value={project.nom||project.titre||''}/></FormField>}
      {mode==='request'&&!project&&<FormField label="Client demandeur"><input className="ui-field-control" readOnly value={`${demand?.clientNom||'Client'}${demand?.clientEmail?` — ${demand.clientEmail}`:''}`}/></FormField>}
      {mode==='project'?<FormField label="Volet concerné" help="Une réunion est rattachée à un seul volet."><Select required value={value?.voletId||''} onChange={e=>update({voletId:e.target.value,participantIds:[]})}><option value="">Sélectionner un volet</option>{volets.map(v=><option key={v.id} value={v.id}>{v.type==='CLIENT'?'Volet client':`Volet partenaire · ${v.partenaireNom||v.partenaireId}`}</option>)}</Select></FormField>:project?<FormField label="Volet concerné"><input className="ui-field-control" readOnly value="Volet client"/></FormField>:null}
      <FormField label="Titre"><input className="ui-field-control" required value={value?.titre||''} onChange={e=>update({titre:e.target.value})}/></FormField>
      {mode==='project'&&<FormField label="Participants" help="Les participants proposés dépendent du volet choisi."><select className="ui-select" multiple size={Math.min(Math.max(participantOptions.length,2),5)} value={(value?.participantIds||[]).map(String)} onChange={e=>update({participantIds:Array.from(e.target.selectedOptions,o=>Number(o.value))})}>{participantOptions.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></FormField>}
      {mode==='request'&&<FormField label="Participants"><input className="ui-field-control" readOnly value={`${demand?.clientNom||'Client'}${project?.managerNom?` · ${project.managerNom}`:''}`}/></FormField>}
      <div className="meeting-form-grid"><FormField label="Début"><input className="ui-field-control" type="datetime-local" required min={!ongoing?new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):undefined} value={start||''} onChange={e=>{const parts=splitLocal(e.target.value);update(mode==='project'?{startDate:parts.date,startTime:parts.time}:{start:e.target.value})}} disabled={ongoing}/></FormField><FormField label="Fin"><input className="ui-field-control" type="datetime-local" min={start||undefined} value={end||''} onChange={e=>{const parts=splitLocal(e.target.value);update(mode==='project'?{endDate:parts.date,endTime:parts.time}:{end:e.target.value})}}/></FormField></div>
      <FormField label="Format"><Select value={value?.type||'EN_LIGNE'} onChange={e=>update({type:e.target.value})}><option value="EN_LIGNE">En ligne</option><option value="PRESENTIEL">Présentiel</option></Select></FormField>
      {value?.type==='EN_LIGNE'?<FormField label="Lien visio"><input className="ui-field-control" type="url" required placeholder="https://…" value={value?.lienVisio||''} onChange={e=>update({lienVisio:e.target.value})}/></FormField>:<><FormField label="Lieu"><input className="ui-field-control" required value={value?.lieuNom||''} onChange={e=>update({lieuNom:e.target.value})}/></FormField><div className="meeting-form-grid"><FormField label="Adresse"><input className="ui-field-control" required value={value?.lieuAdresse||''} onChange={e=>update({lieuAdresse:e.target.value})}/></FormField><FormField label="Ville"><input className="ui-field-control" required value={value?.lieuVille||''} onChange={e=>update({lieuVille:e.target.value})}/></FormField></div><FormField label="Complément"><input className="ui-field-control" value={value?.lieuComplement||''} onChange={e=>update({lieuComplement:e.target.value})}/></FormField></>}
      {mode==='project'&&<FormField label="Rappel"><Select value={value?.rappelMinutes||60} onChange={e=>update({rappelMinutes:Number(e.target.value)})}><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={60}>1 heure</option><option value={120}>2 heures</option><option value={1440}>24 heures</option></Select></FormField>}
      <FormField label="Description"><textarea className="ui-field-control" rows={3} value={value?.description||''} onChange={e=>update({description:e.target.value})}/></FormField>
      {validationError&&<p className="meeting-form-error" role="alert"><Icon name="alertCircle" size={14}/>{validationError}</p>}{warning&&<p className="meeting-form-warning">{warning}</p>}
    </form>
  </Modal>;
}
