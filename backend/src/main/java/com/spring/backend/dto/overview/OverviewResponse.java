package com.spring.backend.dto.overview;

import com.spring.backend.dto.reunion.ReunionResponse;
import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class OverviewResponse {
    private String profil;
    private long nbProjets;
    private long nbProjetsEnCours;
    private long nbClients;
    private long nbPartenaires;
    private long nbReunionsAVenir;
    private Long nbManagers;
    private Long nbInvitationsEnAttente;
    private List<OverviewProjectItem> projetsRecents;
    private List<ReunionResponse> prochainesReunions;
    private List<String> alertes;
}
