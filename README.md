# OpenClaw Talent Agent

Agente standalone para descubrir candidatos técnicos via GitHub API. Output en formato talent-board schema.

## Instalación

```bash
npm install -g openclaw-talent-agent
# o
npx openclaw-talent-agent --position dotnet-lead-spain
```

## Uso

```bash
# Configurar token
export GITHUB_TOKEN="ghp_xxx"

# Ejecutar con config por defecto
openclaw-talent --position dotnet-lead-spain

# O especificar config personalizada
openclaw-talent --config ./mi-posicion.yml --output ./candidatos/
```

## Configuración

Crea un archivo YAML definiendo la posición:

```yaml
# mi-posicion.yml
id: mi-posicion
role: Senior Frontend Developer
seniority: senior

locations:
  - spain
  - mexico

languages:
  - javascript
  - typescript

must_have:
  - React
  - TypeScript

nice_to_have:
  - Next.js
  - Tailwind
```

## Output

Genera archivos JSON según schema talent-board:

```json
{
  "source": "github",
  "agent": "openClawTalent",
  "searched_at": "2026-04-14T10:00:00Z",
  "candidates": [{
    "name": "...",
    "score": 75,
    "fit": "ALTO",
    "location": "Spain",
    "skills": [...],
    "url": "https://github.com/...",
    "linkedin_url": "..."
  }]
}
```

## Variables de entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `GITHUB_TOKEN` | Sí | Token de GitHub (classic) |
| `OUTPUT_DIR` | No | Directorio de salida (default: `./output`) |

## API Programática

```javascript
import { TalentAgent } from 'openclaw-talent-agent';

const agent = new TalentAgent({ githubToken: 'ghp_xxx' });

const candidates = await agent.search({
  locations: ['spain', 'mexico'],
  languages: ['javascript', 'typescript'],
  minFollowers: 10
});

const enriched = await agent.enrich(candidates);

await agent.save(enriched, './output/', 'mi-posicion');
```

## Licencia

MIT
