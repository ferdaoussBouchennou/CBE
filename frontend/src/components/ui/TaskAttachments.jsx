import React,{useCallback,useEffect,useState} from 'react';
import api from '../../api/axios';
import Icon from '../Icon';
import {Button} from './index';
import FileDropzone from './FileDropzone';

export default function TaskAttachments({taskId,userId,canUpload=false,commentaireId,onChange,taskStatus,projectClosed=false}){
  const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selectedFile,setSelectedFile]=useState(null),[uploading,setUploading]=useState(false);
  const load=useCallback(async()=>{if(!taskId)return;setLoading(true);try{const r=await api.get(`/taches/${taskId}/pieces-jointes`);setItems(Array.isArray(r.data)?r.data:[]);setError('')}catch(e){setError(e.response?.data?.error||'Chargement des fichiers impossible.')}finally{setLoading(false)}},[taskId]);
  useEffect(()=>{load()},[load]);
  const download=async(file)=>{try{const r=await api.get(`/taches/${taskId}/pieces-jointes/${file.id}/telechargement`,{responseType:'blob'});const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download=file.nom||'piece-jointe';a.click();URL.revokeObjectURL(url)}catch(e){setError(e.response?.data?.error||'Téléchargement impossible.')}};
  const remove=async(file)=>{try{await api.delete(`/taches/${taskId}/pieces-jointes/${file.id}`);await load();onChange?.()}catch(e){setError(e.response?.data?.error||'Suppression impossible.')}};
  const upload=async()=>{if(!selectedFile)return;setError('');setUploading(true);try{const form=new FormData();form.append('file',selectedFile);if(commentaireId)form.append('commentaireId',commentaireId);await api.post(`/taches/${taskId}/pieces-jointes`,form,{headers:{'Content-Type':'multipart/form-data'}});setSelectedFile(null);await load();onChange?.()}catch(e){setError(e.response?.data?.error||"Le fichier n'a pas pu être joint. Vous pouvez réessayer.")}finally{setUploading(false)}};
  const locked=projectClosed||['TERMINEE','ANNULEE'].includes(String(taskStatus||'').toUpperCase());
  return <div className="task-attachments">
    {locked&&<span className="task-files-locked">{projectClosed?'Projet clôturé : fichiers verrouillés':'Tâche terminée : fichiers verrouillés'}</span>}
    {loading?<span className="ui-skeleton"/>:items.map(file=><div className="task-attachment" key={file.id}><Icon name="file" size={15}/><span className="task-attachment-name" title={file.nom}>{file.nom}</span><span className="task-attachment-meta">{Math.max(1,Math.round((file.taille||0)/1024))} Ko · {file.auteurNom||'Utilisateur'} · {file.createdAt?new Date(file.createdAt).toLocaleDateString('fr-FR'):'—'}</span><Button type="button" variant="ghost" size="sm" onClick={()=>download(file)}>Télécharger</Button>{!locked&&String(file.auteurId)===String(userId)&&<Button type="button" variant="ghost" size="sm" onClick={()=>remove(file)}>Supprimer</Button>}</div>)}
    {error&&<div role="alert" className="task-attachment-error">{error}</div>}
    {canUpload&&!locked&&<><FileDropzone file={selectedFile} onChange={setSelectedFile} disabled={uploading}/>{selectedFile&&<Button type="button" size="sm" disabled={uploading} loading={uploading} onClick={upload}>Déposer le fichier</Button>}</>}
  </div>
}
