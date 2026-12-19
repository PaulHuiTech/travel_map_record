process.env.HOST ||= '0.0.0.0';
process.env.PORT ||= '8080';

await import('../server/index.mjs');
