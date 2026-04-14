#!/usr/bin/env node
import { TalentAgent } from '../src/index.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import YAML from 'yaml';

const args = process.argv.slice(2);

function showHelp() {
  console.log(`
OpenClaw Talent Agent

Uso:
  openclaw-talent --position <slug> [opciones]
  openclaw-talent --config <path> [opciones]

Opciones:
  --position <slug>    Usar config predefinida (ej: dotnet-lead-spain)
  --config <path>      Usar config personalizada (.yml)
  --output <dir>       Directorio de salida (default: ./output)
  --help               Mostrar ayuda

Ejemplos:
  openclaw-talent --position dotnet-lead-spain
  openclaw-talent --config ./mi-posicion.yml --output ./candidatos/
`);
}

async function main() {
  if (args.includes('--help') || args.length === 0) {
    showHelp();
    process.exit(0);
  }

  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) {
    console.error('Error: GITHUB_TOKEN no definido');
    process.exit(1);
  }

  const positionIndex = args.indexOf('--position');
  const configIndex = args.indexOf('--config');
  const outputIndex = args.indexOf('--output');

  let config;

  if (positionIndex >= 0) {
    const position = args[positionIndex + 1];
    const configPath = new URL(`../examples/${position}.yml`, import.meta.url);
    try {
      const content = readFileSync(configPath, 'utf8');
      config = YAML.parse(content);
    } catch (e) {
      console.error(`Posición no encontrada: ${position}`);
      console.log('Usa --config para especificar tu propio archivo');
      process.exit(1);
    }
  } else if (configIndex >= 0) {
    const configPath = resolve(args[configIndex + 1]);
    const content = readFileSync(configPath, 'utf8');
    config = YAML.parse(content);
  } else {
    console.error('Especifica --position o --config');
    process.exit(1);
  }

  const outputDir = outputIndex >= 0 
    ? resolve(args[outputIndex + 1]) 
    : './output';

  console.log(`🎯 Posición: ${config.role}`);
  console.log(`📍 Ubicaciones: ${config.locations?.join(', ')}`);
  console.log(`💻 Lenguajes: ${config.languages?.join(', ')}`);
  console.log();

  const agent = new TalentAgent({ githubToken });

  try {
    const result = await agent.run({ config, outputDir });
    console.log(`\n✅ ${result.total} candidatos guardados en ${result.files.length} archivos`);
    result.files.forEach(f => console.log(`   ${f}`));
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  }
}

main();
