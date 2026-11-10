package com.spring.backend.dto.document;
import lombok.*;
import java.util.List;
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class DocumentSearchResponse { private List<DocumentResponse> items; private int page; private int taille; private long total; private int totalPages; }
