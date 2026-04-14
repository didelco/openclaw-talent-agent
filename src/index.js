import { writeFile, mkdir } from 'fs/promises';
import { join, basename } from 'path';

/**
 * OpenClaw Talent Agent
 * Descubre candidatos técnicos via GitHub API
 */
export class TalentAgent {
  constructor({ githubToken }) {
    this.githubToken = githubToken;
    this.baseUrl = 'https://api.github.com';
  }

  /**
   * Ejecuta pipeline completo: busca -> enriquece -> guarda
   */
  async run({ config, outputDir }) {
    console.log('📡 Buscando candidatos...');
    const raw = await this.search(config);
    console.log(`   Encontrados: ${raw.length}`);

    console.log('\n✨ Enriqueciendo perfiles...');
    const enriched = await this.enrich(raw);
    console.log(`   Enriquecidos: ${enriched.length}`);

    console.log('\n💾 Guardando...');
    const files = await this.save(enriched, outputDir, config.id);

    return { total: enriched.length, files };
  }

  /**
   * Busca candidatos en GitHub
   */
  async search({ locations, languages, minFollowers = 10 }) {
    const candidates = [];
    const seen = new Set();

    for (const location of locations || ['spain']) {
      for (const language of languages || ['typescript']) {
        const query = `location:${location} language:${language} followers:>${minFollowers}`;
        const url = `${this.baseUrl}/search/users?q=${encodeURIComponent(query)}&per_page=100`;

        const response = await fetch(url, {
          headers: {
            'Authorization': `token ${this.githubToken}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'openclaw-talent-agent/1.0'
          }
        });

        if (!response.ok) {
          console.error(`   Error ${response.status}: ${location}/${language}`);
          continue;
        }

        const data = await response.json();
        
        for (const user of data.items || []) {
          if (!seen.has(user.login)) {
            seen.add(user.login);
            candidates.push({
              login: user.login,
              profile_url: user.html_url,
              source_location: location,
              source_language: language
            });
          }
        }

        // Rate limit: max 30 search/min
        await this.sleep(2000);
      }
    }

    return candidates;
  }

  /**
   * Enriquece perfil con datos detallados
   */
  async enrich(candidates) {
    const enriched = [];

    for (const candidate of candidates) {
      try {
        const profile = await this.enrichOne(candidate.login);
        if (profile) enriched.push(profile);
        await this.sleep(500); // Rate limit friendly
      } catch (e) {
        // Skip failed profiles
      }
    }

    // Sort by score
    return enriched.sort((a, b) => b.score - a.score);
  }

  async enrichOne(login) {
    const [userRes, reposRes] = await Promise.all([
      fetch(`${this.baseUrl}/users/${login}`, {
        headers: { 
          'Authorization': `token ${this.githubToken}`,
          'User-Agent': 'openclaw-talent-agent/1.0'
        }
      }),
      fetch(`${this.baseUrl}/users/${login}/repos?per_page=100&sort=updated`, {
        headers: { 
          'Authorization': `token ${this.githubToken}`,
          'User-Agent': 'openclaw-talent-agent/1.0'
        }
      })
    ]);

    if (!userRes.ok) return null;

    const user = await userRes.json();
    const repos = reposRes.ok ? await reposRes.json() : [];

    // Metrics
    const totalStars = repos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
    const accountAge = new Date().getFullYear() - new Date(user.created_at).getFullYear();
    const recentlyActive = repos.some(r => {
      const updated = new Date(r.pushed_at || r.updated_at);
      return (Date.now() - updated.getTime()) < 180 * 24 * 60 * 60 * 1000; // 6 meses
    });

    // Languages
    const languages = [...new Set(repos.map(r => r.language).filter(Boolean))];

    // .NET detection
    const hasDotnet = repos.some(r => 
      ['C#', 'F#'].includes(r.language) ||
      (r.name && r.name.toLowerCase().match(/\.(net|dotnet)/))
    );

    // LinkedIn guess
    const linkedinUrl = user.name 
      ? `https://linkedin.com/in/${user.name.toLowerCase().replace(/[^a-z]/g, '')}`
      : null;

    // Score calculation
    let score = 50;
    if (hasDotnet) score += 15;
    if (accountAge >= 7) score += 10;
    if (accountAge >= 10) score += 5;
    if (totalStars > 100) score += 10;
    if (recentlyActive) score += 10;
    if (user.followers > 50) score += 5;

    score = Math.min(score, 100);

    // Fit
    const fit = score >= 80 ? 'ALTO' : score >= 60 ? 'MEDIO' : 'BAJO';

    // Signals
    const signals = [
      hasDotnet && '.NET experience',
      accountAge >= 7 && `${accountAge} years on GitHub`,
      recentlyActive && 'Recently active',
      totalStars > 50 && `${totalStars} stars`
    ].filter(Boolean).join('. ');

    return {
      name: user.name || user.login,
      headline: user.bio?.substring(0, 200) || `Developer with ${user.followers || 0} followers`,
      score,
      fit,
      location: user.location || 'Unknown',
      skills: languages.slice(0, 8),
      url: user.html_url,
      email: user.email,
      linkedin_url: linkedinUrl,
      github_login: user.login,
      positive_signals: signals || null,
      negative_signals: null,
      notes: `Company: ${user.company || 'N/A'}. Repos: ${repos.length}. Stars: ${totalStars}`,
      agent: 'openClawTalent',
      source: 'github'
    };
  }

  /**
   * Guarda candidatos en formato talent-board
   */
  async save(candidates, outputDir, positionId) {
    await mkdir(join(outputDir, positionId), { recursive: true });

    const date = new Date().toISOString().split('T')[0];
    const chunkSize = 500;
    const chunks = [];

    for (let i = 0; i < candidates.length; i += chunkSize) {
      chunks.push(candidates.slice(i, i + chunkSize));
    }

    const files = [];

    for (let i = 0; i < chunks.length; i++) {
      const suffix = i === 0 ? '' : `-${i + 1}`;
      const filename = `github-${date}${suffix}.candidates.json`;
      const filepath = join(outputDir, positionId, filename);

      const output = {
        source: 'github',
        agent: 'openClawTalent',
        searched_at: new Date().toISOString(),
        total_candidates: candidates.length,
        batch_number: i + 1,
        total_batches: chunks.length,
        candidates: chunks[i]
      };

      await writeFile(filepath, JSON.stringify(output, null, 2));
      files.push(filepath);
    }

    return files;
  }

  sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }
}

export default TalentAgent;
