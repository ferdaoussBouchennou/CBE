package com.spring.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

import java.io.Serializable;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class ReunionParticipantId implements Serializable {

    @Column(name = "reunion_id")
    private Long reunionId;

    @Column(name = "utilisateur_id")
    private Long utilisateurId;
}
