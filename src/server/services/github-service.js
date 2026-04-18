function createGitHubService({ githubToken }) {
  function buildHeaders() {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dashhhh-github-language-dashboard',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    if (githubToken) {
      headers.Authorization = `Bearer ${githubToken}`;
    }

    return headers;
  }

  async function fetchRepoLanguages(repo) {
    const response = await fetch(`https://api.github.com/repos/${repo}/languages`, {
      headers: buildHeaders(),
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`Repository not found or inaccessible: ${repo}`);
      }
      if (response.status === 403) {
        throw new Error('GitHub rate limit reached or access denied');
      }
      throw new Error(`GitHub API error (${response.status}) for repo: ${repo}`);
    }

    return response.json();
  }

  async function fetchUserPublicRepos(username) {
    const repos = [];
    let page = 1;

    while (true) {
      const response = await fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/repos?type=public&sort=updated&per_page=100&page=${page}`,
        { headers: buildHeaders() },
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(`GitHub user not found: ${username}`);
        }
        if (response.status === 403) {
          throw new Error('GitHub rate limit reached or access denied');
        }
        throw new Error(`GitHub API error (${response.status}) for user: ${username}`);
      }

      const pageRepos = await response.json();
      if (!Array.isArray(pageRepos) || pageRepos.length === 0) {
        break;
      }

      for (const repo of pageRepos) {
        if (repo?.full_name && !repo.fork) {
          repos.push(repo.full_name);
        }
      }

      if (pageRepos.length < 100) {
        break;
      }

      page += 1;
    }

    return repos;
  }

  return {
    fetchRepoLanguages,
    fetchUserPublicRepos,
  };
}

module.exports = {
  createGitHubService,
};