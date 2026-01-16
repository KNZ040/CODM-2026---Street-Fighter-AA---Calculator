# AI PROJECT SPECIFICATIONS & CONSTRAINTS

> **CRITICAL INSTRUCTION FOR AI AGENTS:**
> This file defines the absolute boundaries of the project. Any modification or feature suggestion MUST adhere to these constraints.

## 1. ZERO-COST / ZERO-DEPENDENCY MANDATE
*   **NO EXTERNAL AI APIS:** Do NOT integrate OpenAI, Gemini, Claude, or any other LLM API. The application must run **100% client-side** without incurring token costs or requiring internet access for logic.
*   **NO BACKEND:** The application is Serverless. Do not suggest adding Node.js servers, Python backends, or Cloud Functions.
*   **NO DATABASE:** Do not suggest MongoDB, PostgreSQL, or Firebase. Data persistence is limited to browser memory (runtime) only.

## 2. DATA INTEGRITY (HARDCODED STATIC DATA)
The application relies on specific, static game data found in `index.tsx` (CSV strings and JSON objects).
*   **DO NOT REFACTOR TO FETCH:** Keep data hardcoded as `const` strings. The game data (Street Fighter AA in CODM) is a static minigame and does not receive live updates.
*   **DATA SOURCE:**
    *   `STATUS_LOOKUP_CSV`: Base stats.
    *   `PF_LOOKUP_CSV`: Weapon stats.
    *   `EFFECTS_CSV`: Item effects/passives.
    *   `CD_DB`: Module definitions.
*   **LOGIC:** The parsing logic (`parseData`) is essential to convert these strings into usable objects at runtime.

## 3. GAME META & ALGORITHMIC LOGIC
The optimizer is not a generic calculator; it is tuned for a specific "Meta".

### The "30-Second Rule" (Win Condition)
*   **Context:** Matches last max 30 seconds.
*   **Rule:** If no KO occurs, the player with the **Highest HP** wins.
*   **AI Implication:** When analyzing or adjusting scoring algorithms, **HP (Health)**, **Heal**, **Lifesteal**, and **Reflect** must be weighted significantly higher than **DPS**.
    *   *Bad Advice:* "Maximize DPS to kill fast." (Incorrect for this game).
    *   *Good Advice:* "Maximize Sustainability to win the timeout decision." (Correct).

### Optimization Algorithm
*   **Method:** Combinatorial Brute Force with Heuristic Pruning.
*   **Performance Constraint:** The algorithm runs in the main thread. It **MUST** utilize `setTimeout` or `requestAnimationFrame` yielding (chunking) to prevent freezing the UI. Never remove the async delays in the optimization loops.

## 4. TECH STACK & FILE STRUCTURE
*   **Structure:** Single-File Component architecture (`index.tsx`) for maximum portability. Do not split into multiple files unless absolutely necessary for size limits.
*   **Framework:** React 19 (ESM imports via `importmap`).
*   **Styling:** TailwindCSS (CDN).
*   **Icons:** Lucide-React.

## 5. SUMMARY OF FUNCTIONALITY
1.  **Builder:** Manual selection of 6 items (1 Status, 2 Weapons, 3 Modules).
2.  **Optimizer:** Algorithmic search for the best mathematical loadout based on the weighted scenario.
3.  **God Mode:** A preset flag to run the optimizer with deeper search depth.

---
**END OF SPECIFICATIONS**
