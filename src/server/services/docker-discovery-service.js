const fs = require('fs');
const http = require('http');
const { execFile } = require('child_process');

function uniquePorts(values = []) {
  return Array.from(new Set(values.filter((value) => Number.isFinite(value) && value > 0)));
}

function inferLocalUrl(port) {
  const protocol = port === 443 ? 'https' : 'http';
  return `${protocol}://localhost:${port}`;
}

function extractPublicPortsFromSocket(ports = []) {
  if (!Array.isArray(ports)) return [];
  return uniquePorts(ports.map((item) => Number(item?.PublicPort)));
}

function extractPublicPortsFromCli(portsText = '') {
  const values = String(portsText || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const left = part.split('->')[0] || '';
      const lastColon = left.lastIndexOf(':');
      const raw = lastColon >= 0 ? left.slice(lastColon + 1) : left;
      const matched = raw.match(/\d+/);
      return matched ? Number(matched[0]) : Number.NaN;
    });

  return uniquePorts(values);
}

function normalizePorts(ports = []) {
  if (!Array.isArray(ports) || !ports.length) return '-';
  const items = ports.map((item) => {
    if (!item.PublicPort) return `${item.PrivatePort}/${item.Type}`;
    return `${item.PublicPort}:${item.PrivatePort}/${item.Type}`;
  });
  return Array.from(new Set(items)).join(', ');
}

function normalizeName(name = '') {
  return String(name || '').replace(/^\//, '');
}

function parseDockerContainer(container) {
  const fromCli = container?.__fromCli === true;
  const name = normalizeName(fromCli ? container.Name : (Array.isArray(container.Names) ? container.Names[0] : container.Names));
  const portsText = fromCli ? String(container.Ports || '-') : normalizePorts(container.Ports);
  const publicPorts = fromCli ? extractPublicPortsFromCli(container.Ports) : extractPublicPortsFromSocket(container.Ports);
  const localUrls = publicPorts.map((port) => inferLocalUrl(port));

  return {
    id: String(fromCli ? container.ID : container.Id || '').slice(0, 12),
    name,
    image: String(container.Image || ''),
    state: String(container.State || ''),
    status: String(container.Status || ''),
    ports: portsText,
    publicPorts,
    localUrls,
    primaryUrl: localUrls[0] || null,
  };
}

function fetchFromDockerSocket({ socketPath, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      socketPath,
      path: '/containers/json?all=0',
      method: 'GET',
      timeout: timeoutMs,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`docker socket responded ${res.statusCode}`));
          return;
        }
        try {
          const parsed = JSON.parse(body);
          resolve(Array.isArray(parsed) ? parsed : []);
        } catch (error) {
          reject(new Error(`invalid docker socket response: ${error.message}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('docker socket request timeout'));
    });
    req.on('error', reject);
    req.end();
  });
}

function fetchDockerInfoFromSocket({ socketPath, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      socketPath,
      path: '/info',
      method: 'GET',
      timeout: timeoutMs,
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`docker info socket responded ${res.statusCode}`));
          return;
        }
        try {
          const parsed = JSON.parse(body);
          resolve(parsed && typeof parsed === 'object' ? parsed : {});
        } catch (error) {
          reject(new Error(`invalid docker info response: ${error.message}`));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy(new Error('docker info socket request timeout'));
    });
    req.on('error', reject);
    req.end();
  });
}

function fetchFromDockerCli({ timeoutMs }) {
  return new Promise((resolve, reject) => {
    execFile(
      'docker',
      ['ps', '--format', '{{json .}}'],
      { timeout: timeoutMs, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }

        const rows = String(stdout || '')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => JSON.parse(line));

        resolve(rows.map((row) => ({ ...row, __fromCli: true })));
      },
    );
  });
}

function fetchDockerInfoFromCli({ timeoutMs }) {
  return new Promise((resolve, reject) => {
    execFile(
      'docker',
      ['info', '--format', '{{json .}}'],
      { timeout: timeoutMs, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }

        try {
          const parsed = JSON.parse(String(stdout || '').trim() || '{}');
          resolve(parsed && typeof parsed === 'object' ? parsed : {});
        } catch (parseError) {
          reject(parseError);
        }
      },
    );
  });
}

function normalizeDockerHostInfo(info = {}) {
  const operatingSystem = String(info.OperatingSystem || '').trim();
  const osType = String(info.OSType || '').trim();
  const architecture = String(info.Architecture || '').trim();
  const kernelVersion = String(info.KernelVersion || '').trim();
  const name = String(info.Name || '').trim();

  if (!operatingSystem && !osType && !architecture && !kernelVersion && !name) {
    return null;
  }

  return {
    operatingSystem: operatingSystem || null,
    osType: osType || null,
    architecture: architecture || null,
    kernelVersion: kernelVersion || null,
    name: name || null,
  };
}

function createDockerDiscoveryService({
  enabled,
  socketPath,
  timeoutMs,
  appContainerName,
}) {
  async function discoverRunningServices() {
    if (!enabled) {
      return {
        enabled: false,
        source: 'disabled',
        services: [],
        message: 'docker discovery disabled',
      };
    }

    const preferredSocket = fs.existsSync(socketPath);

    try {
      const containers = preferredSocket
        ? await fetchFromDockerSocket({ socketPath, timeoutMs })
        : await fetchFromDockerCli({ timeoutMs });
      const rawHostInfo = preferredSocket
        ? await fetchDockerInfoFromSocket({ socketPath, timeoutMs })
        : await fetchDockerInfoFromCli({ timeoutMs });
      const host = normalizeDockerHostInfo(rawHostInfo);

      const currentName = String(appContainerName || '').trim();
      const services = containers
        .map(parseDockerContainer)
        .filter((item) => item.name)
        .filter((item) => !currentName || item.name !== currentName)
        .sort((a, b) => a.name.localeCompare(b.name));

      return {
        enabled: true,
        source: preferredSocket ? 'docker-socket' : 'docker-cli',
        services,
        host,
      };
    } catch (error) {
      return {
        enabled: true,
        source: preferredSocket ? 'docker-socket' : 'docker-cli',
        services: [],
        error: error.message || 'docker discovery failed',
      };
    }
  }

  return {
    discoverRunningServices,
  };
}

module.exports = {
  createDockerDiscoveryService,
};