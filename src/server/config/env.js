const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const ROOT_DIR = path.join(__dirname, '..', '..', '..');

module.exports = {
  ROOT_DIR,
  PORT: Number(process.env.PORT || 3000),
  CACHE_TTL_SECONDS: Number(process.env.CACHE_TTL_SECONDS || 300),
  GITHUB_TOKEN: process.env.GITHUB_TOKEN,
  BILIBILI_DEFAULT_MID: process.env.BILIBILI_DEFAULT_MID || '12027943',
  HOST_PROC_STAT_PATH: process.env.HOST_PROC_STAT_PATH || '/host/proc/stat',
  DOCKER_DISCOVERY_ENABLED: String(process.env.DOCKER_DISCOVERY_ENABLED || 'true').toLowerCase() === 'true',
  DOCKER_SOCKET_PATH: process.env.DOCKER_SOCKET_PATH || '/var/run/docker.sock',
  DOCKER_DISCOVERY_TIMEOUT_MS: Number(process.env.DOCKER_DISCOVERY_TIMEOUT_MS || 2000),
  APP_CONTAINER_NAME: process.env.APP_CONTAINER_NAME || 'github-language-dashboard',
  DATA_DIR: path.join(ROOT_DIR, 'data'),
  CONFIG_FILE: path.join(ROOT_DIR, 'data', 'user-config.json'),
  PUBLIC_DIR: path.join(ROOT_DIR, 'public'),
};