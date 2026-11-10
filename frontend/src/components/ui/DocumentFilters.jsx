import React, { useMemo, useState } from 'react';
import Icon from '../Icon';
import {Button,FormField,Select,Toolbar} from './index';

export default function DocumentFilters({filters,onChange,onReset,projects=[],tasks=[],steps=[],clients=[],showClient=false,showTask=true}){
 const [advancedOpen,setAdvancedOpen]=useState(false);
 const set=(key,value)=>onChange({...filters,[key]:value,page:0});
 const period=(key)=>{const now=new Date(),fmt=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;let from='';const end=fmt(now);if(key==='TODAY')from=end;else if(key==='7'||key==='30'){const date=new Date(now);date.setDate(date.getDate()-Number(key));from=fmt(date)}else if(key==='MONTH')from=fmt(new Date(now.getFullYear(),now.getMonth(),1));else from=`${now.getFullYear()}-01-01`;onChange({...filters,du:from,au:end,page:0})};
 const visibleTasks=tasks.filter(t=>!filters.projetId||!t.projetId||String(t.projetId)===String(filters.projetId));
 const advancedKeys=['du','au','tacheId','deposePar','type','size','sujetId',...(showClient?['clientId']:[])];
 const activeAdvanced=advancedKeys.filter(key=>filters[key]).length;
 const chips=useMemo(()=>Object.entries({q:'Recherche',projetId:'Projet',origine:'Origine',du:'Du',au:'Au',...(showTask?{tacheId:'Tâche'}:{}),deposePar:'Déposé par',type:'Type',size:'Taille',sujetId:'Étape',...(showClient?{clientId:'Client'}:{})}).filter(([key])=>filters[key]),[filters,showClient,showTask]);
 const chipValue=(key,value)=>key==='projetId'?projects.find(p=>String(p.id)===String(value))?.nom||value:key==='tacheId'?tasks.find(t=>String(t.id)===String(value))?.titre||value:key==='sujetId'?`Étape ${value}`:key==='type'?({PDF:'PDF',IMAGE:'Image',OFFICE:'Office',AUTRE:'Autre'}[value]||value):key==='size'?({LT1:'< 1 Mo',1_5:'1–5 Mo',GT5:'> 5 Mo'}[value]||value):value;
 return <div className="doc-filter-group">
  <Toolbar className="document-filter-toolbar">
   <FormField className="doc-filter-search"><span className="doc-search-icon"><Icon name="search" size={15}/></span><input aria-label="Rechercher un fichier" className="ui-field-control" value={filters.q||''} onChange={e=>set('q',e.target.value)} placeholder="Rechercher un fichier"/></FormField>
   <FormField><Select aria-label="Projet" value={filters.projetId||''} onChange={e=>set('projetId',e.target.value)}><option value="">Tous les projets</option>{projects.map(p=><option key={p.id} value={p.id}>{p.nom||p.titre}</option>)}</Select></FormField>
   <FormField><Select aria-label="Origine" value={filters.origine||''} onChange={e=>set('origine',e.target.value)}><option value="">Toutes les origines</option><option value="TACHE">Tâche</option><option value="DEMANDE">Demande</option><option value="PROJET">Projet</option></Select></FormField>
   <FormField><Select aria-label="Tri" value={filters.tri||'RECENT'} onChange={e=>set('tri',e.target.value)}><option value="RECENT">Plus récent</option><option value="ANCIEN">Plus ancien</option><option value="NOM_ASC">Nom A–Z</option><option value="NOM_DESC">Nom Z–A</option><option value="TAILLE">Taille</option></Select></FormField>
   <details className="doc-filter-popover"><summary className="ui-button ui-button--secondary ui-button--sm"><Icon name="calendar" size={14}/> Période{filters.du||filters.au?' · active':''}</summary><div className="doc-filter-popover-panel"><div className="doc-filter-period-buttons">{[['TODAY','Aujourd’hui'],['7','7 jours'],['30','30 jours'],['MONTH','Ce mois'],['YEAR','Cette année']].map(([id,label])=><Button key={id} type="button" variant="ghost" size="sm" onClick={()=>period(id)}>{label}</Button>)}</div><div className="doc-filter-date-fields"><input aria-label="Date de début" className="ui-field-control" type="date" value={filters.du||''} onChange={e=>set('du',e.target.value)}/><input aria-label="Date de fin" className="ui-field-control" type="date" value={filters.au||''} onChange={e=>set('au',e.target.value)}/></div></div></details>
   <details className="doc-filter-advanced"><summary className="ui-button ui-button--secondary ui-button--sm">Filtres{activeAdvanced>0&&<span className="doc-filter-count">{activeAdvanced}</span>}</summary><div className="doc-filter-advanced-panel">
    {showClient&&<FormField><Select aria-label="Client" value={filters.clientId||''} onChange={e=>set('clientId',e.target.value)}><option value="">Tous les clients</option>{clients.map(c=><option key={c.id} value={c.id}>{c.nom}</option>)}</Select></FormField>}
    {showTask&&<FormField><Select aria-label="Tâche liée" value={filters.tacheId||''} onChange={e=>set('tacheId',e.target.value)}><option value="">Toutes les tâches</option>{visibleTasks.map(t=><option value={t.id} key={t.id}>{t.titre}</option>)}</Select></FormField>}
    <FormField><Select aria-label="Déposé par" value={filters.deposePar||''} onChange={e=>set('deposePar',e.target.value)}><option value="">Tous les auteurs</option><option value="MOI">Moi</option><option value="ENTREPRISE">Entreprise</option></Select></FormField>
    <FormField><Select aria-label="Type de fichier" value={filters.type||''} onChange={e=>set('type',e.target.value)}><option value="">Tous les types</option><option value="PDF">PDF</option><option value="IMAGE">Image</option><option value="OFFICE">Office</option><option value="AUTRE">Autre</option></Select></FormField>
    <FormField><Select aria-label="Taille" value={filters.size||''} onChange={e=>set('size',e.target.value)}><option value="">Toutes les tailles</option><option value="LT1">&lt; 1 Mo</option><option value="1_5">1–5 Mo</option><option value="GT5">&gt; 5 Mo</option></Select></FormField>
    <FormField><Select aria-label="Étape du workflow" value={filters.sujetId||''} onChange={e=>set('sujetId',e.target.value)}><option value="">Toutes les étapes</option>{steps.map(s=><option value={s.id} key={s.id}>{s.nom||`Étape ${s.id}`}</option>)}</Select></FormField>
   </div></details>
   <Button type="button" variant="ghost" size="sm" onClick={onReset}>Réinitialiser</Button>
  </Toolbar>
  {chips.length>0&&<div className="doc-filter-active-chips">{chips.map(([key,value])=><button type="button" key={key} className="doc-filter-chip" onClick={()=>set(key,'')}><span>{chipValue(key,value)}</span><span aria-hidden="true">×</span></button>)}</div>}
 </div>
}
