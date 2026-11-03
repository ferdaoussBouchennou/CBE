#!/usr/bin/env python3
"""
Patch ReunionService.java: enrich the toResponse() method.
"""
import re

path = r"backend\src\main\java\com\spring\backend\service\ReunionService.java"

with open(path, "r", encoding="utf-8", errors="replace") as f:
    content = f.read()

# Find the block starting at "Long projetId" and ending at ".voletId(reunion.getVolet()"
# Replace with enriched version that includes volet/clientNom/partenaireNom
old_pattern = (
    r"        Long projetId = reunion\.getProjet\(\) != null \? reunion\.getProjet\(\)\.getId\(\) : null;\n"
    r"        String projetNom = reunion\.getProjet\(\) != null\n"
    r"                \? reunion\.getProjet\(\)\.getNom\(\)\n"
    r"                : \(reunion\.getDemande\(\) != null \? \(\"Demande: \" \+ reunion\.getDemande\(\)\.getTitre\(\)\) : \"[^\"]+\"\);\n"
    r"\n"
    r"        return ReunionResponse\.builder\(\)\n"
    r"                \.id\(reunion\.getId\(\)\)\n"
    r"                \.projetId\(projetId\)\n"
    r"                \.projetNom\(projetNom\)\n"
    r"                \.demandeId\(reunion\.getDemande\(\) != null \? reunion\.getDemande\(\)\.getId\(\) : null\)\n"
    r"                \.voletId\(reunion\.getVolet\(\) != null \? reunion\.getVolet\(\)\.getId\(\) : null\)"
)

new_block = (
    "        Long projetId = reunion.getProjet() != null ? reunion.getProjet().getId() : null;\n"
    "        String projetNom = reunion.getProjet() != null\n"
    "                ? reunion.getProjet().getNom()\n"
    "                : (reunion.getDemande() != null ? (\"Demande: \" + reunion.getDemande().getTitre()) : \"G\u00e9n\u00e9ral\");\n"
    "\n"
    "        Volet volet = reunion.getVolet();\n"
    "        String voletType = volet != null && volet.getType() != null ? volet.getType() : \"CLIENT\";\n"
    "        String voletNom = \"PARTENAIRE\".equalsIgnoreCase(voletType) ? \"Volet partenaire\" : \"Volet client\";\n"
    "        String clientNom = (reunion.getProjet() != null && reunion.getProjet().getClient() != null)\n"
    "                ? (reunion.getProjet().getClient().getRaisonSociale() != null\n"
    "                    ? reunion.getProjet().getClient().getRaisonSociale()\n"
    "                    : (reunion.getProjet().getClient().getPrenom() + \" \" + reunion.getProjet().getClient().getNom()).trim())\n"
    "                : null;\n"
    "        String partenaireNom = (volet != null && volet.getPartenaire() != null)\n"
    "                ? (volet.getPartenaire().getRaisonSociale() != null\n"
    "                    ? volet.getPartenaire().getRaisonSociale()\n"
    "                    : (volet.getPartenaire().getPrenom() + \" \" + volet.getPartenaire().getNom()).trim())\n"
    "                : null;\n"
    "        String avecNom = \"PARTENAIRE\".equalsIgnoreCase(voletType) ? partenaireNom : clientNom;\n"
    "\n"
    "        return ReunionResponse.builder()\n"
    "                .id(reunion.getId())\n"
    "                .projetId(projetId)\n"
    "                .projetNom(projetNom)\n"
    "                .demandeId(reunion.getDemande() != null ? reunion.getDemande().getId() : null)\n"
    "                .voletId(volet != null ? volet.getId() : null)\n"
    "                .voletType(voletType)\n"
    "                .voletNom(voletNom)\n"
    "                .avecNom(avecNom)\n"
    "                .clientNom(clientNom)\n"
    "                .partenaireNom(partenaireNom)"
)

new_content, n = re.subn(old_pattern, new_block, content)
print(f"Replacements made: {n}")

if n > 0:
    with open(path, "w", encoding="utf-8") as f:
        f.write(new_content)
    print("File written successfully.")
else:
    print("ERROR: Pattern not matched! Trying simpler approach...")
    # Simpler: find by line numbers
    lines = content.split('\n')
    # Find the "Long projetId" line
    for i, line in enumerate(lines):
        if "Long projetId = reunion.getProjet() != null" in line:
            print(f"  Found at line {i+1}: {repr(line)}")
            # Find ".voletId(reunion.getVolet()"
            for j in range(i, min(i+20, len(lines))):
                if ".voletId(reunion.getVolet()" in lines[j]:
                    print(f"  voletId line at {j+1}: {repr(lines[j])}")
                    break
            break
