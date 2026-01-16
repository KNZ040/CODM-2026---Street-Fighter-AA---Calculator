# Street Fighter AA (CODM SFAA) - Optimizer & Builder

## 1. Project Context & Doel
Deze applicatie is een **Client-Side Loadout Optimizer** voor de "Street Fighter AA" minigame binnen **Call of Duty Mobile (CODM)**. 

### De Spelregels (De "Why")
Het spel is een statische minigame waarbij de speler items verzamelt en een loadout samenstelt om te vechten.
*   **Win Conditie (De 30s Meta):** Elk gevecht duurt maximaal 30 seconden. Als er geen knock-out is, wint de speler met de meeste resterende HP. Dit maakt **Sustainability (Heal/Lifesteal)** en **Reflect** belangrijker dan pure DPS.
*   **Statische Data:** De items in deze minigame veranderen niet (geen live updates, geen patches). Daarom is **alle data hardcoded** in de applicatie. Er is geen externe database of API nodig.

---

## 2. Applicatie Functionaliteiten

### A. Loadout Builder (Handmatig)
*   Stelt gebruikers in staat om handmatig 6 items te kiezen:
    *   **1x Status:** De basis van de build (HP, Drive).
    *   **2x Prizefighters:** De wapens (DPS, Crit).
    *   **3x CD Modules:** Passieve bonussen en triggers.
*   **Live Analyse:** Toont direct de totale stats (HP, DPS, Crit %) en actieve tags/effecten.
*   **Inspector:** Een gedetailleerde pop-up toont de ruwe stats en effectbeschrijvingen van een geselecteerd item.

### B. Optimizer (Automatisch / "God Mode")
*   **Doel:** Berekent wiskundig de sterkste combinaties uit miljoenen mogelijkheden.
*   **Algorithm:** Een "Brute Force" aanpak met heuristiek (Pruning) om de browser niet te laten vastlopen.
*   **Resultaat:** Genereert een Top 5 lijst van loadouts, inclusief een strategische analyse (Pros/Cons) gebaseerd op de 30s Meta.

---

## 3. Het Wiskundige Model (De "Power Score")

De applicatie berekent een **Power Score** om loadouts te vergelijken. Dit is complexer dan simpelweg stats optellen.

### Stap 1: Normalisatie
Omdat stats verschillende schalen hebben (HP ≈ 5000, Crit Rate ≈ 20%), worden alle stats genormaliseerd naar een schaal van `0.0` tot `1.0`.
*   *Formule:* `(Waarde - Min) / (Max - Min)`

### Stap 2: Weging (Scenarios)
De genormaliseerde waarden worden vermenigvuldigd met gewichten afhankelijk van het gekozen scenario.
*   **Scenario "Ultimate (Meta)":**
    *   `w_hp`: 1.50 (Zeer hoog, want HP = Winnen op tijd).
    *   `w_dps`: 1.10 (Secundair).
    *   `tag_w["reflect"]`: 2.5 (Extreem hoog, straft de vijand en beschermt HP).
    *   `tag_w["heal"]`: 2.0 (Essentieel voor de 30s regel).

### Stap 3: Tag Systeem & Synergieën
Elk item heeft "Tags" (bijv. `precision`, `heal`, `corrosion`). De optimizer zoekt naar specifieke combinaties van tags over de hele loadout:
*   **Reflect + Sustain (Meta King):** `Reflect` + (`Heal` OF `Lifesteal`) = **+1.50 Bonus**.
*   **Crit Burst:** `GuaranteedCrit` + `Precision` = **+1.25 Bonus**.
*   **Penalty:** `SelfDamage` zonder `Heal` = **-0.80 Strafpunt**.

---

## 4. Technische Implementatie & AI Logica

> **VOOR AI AGENTS:** Lees `AI_SPECIFICATIONS.md` voor strikte regels omtrent API gebruik en datastructuur.

### Data Structuur (Hardcoded)
De data zit in `index.tsx` als CSV strings (`STATUS_LOOKUP_CSV`, etc.) en JSON objecten (`CD_DB`).
*   **Reden:** Single-file portability en statische game data.
*   **Parsing:** Bij het laden (`useEffect`) worden deze strings geparsed naar objecten.
*   **Mocking:** Omdat de volledige stat-sheet van de game niet publiek is, genereert de functie `generateMockStats` realistische waarden gebaseerd op de "Tier" (S/A/B) van een item om simulaties mogelijk te maken.

### Optimalisatie Algoritme (Loop)
Het vinden van de beste set is een `nCr` probleem.
1.  **Pruning (Snoeien):** De optimizer berekent eerst de score van elk individueel item. Alleen de top X (instelbaar, standaard 12) van elke categorie wordt gebruikt voor combinaties. Dit reduceert de zoekruimte van miljarden naar duizenden.
2.  **Async Chunking:** Om de UI responsief te houden (60fps), pauzeert de berekeningslus elke 15ms met `await new Promise(r => setTimeout(r, 0));`.
3.  **Combinatoriek:** `Status (Top X) * Prizefighters (Combos van 2 uit Top X) * CD (Combos van 3 uit Top 2X)`.

### UI/UX
*   **Framework:** React 19 (via ESM imports).
*   **Styling:** TailwindCSS (via CDN).
*   **Icons:** Lucide-React.
*   **Bestandsstructuur:** Alles bevindt zich in `index.tsx` voor eenvoudige distributie.

---

## 5. Gebruiksaanwijzing voor Ontwikkelaars

Als je deze applicatie aanpast, houd rekening met:
1.  **Verander de Data niet dynamisch:** De gebruiker verwacht de vaste items uit CODM. Voeg items toe aan de CSV strings of `CD_DB`, maak geen fetch calls naar externe API's.
2.  **30s Regel is Heilig:** Verander de gewichten in `SCENARIOS["Ultimate"]` niet zomaar. De nadruk op HP en Reflect is essentieel voor de correctheid van het advies.
3.  **Performance:** Verwijder nooit de `setTimeout` in de `Optimizer` loop, anders bevriest de browser.
4.  **Geen Kosten:** Voeg nooit betaalde API's toe.
