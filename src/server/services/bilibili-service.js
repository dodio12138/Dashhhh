const https = require('https');

function createTaggedError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  if (details) error.details = details;
  return error;
}

function httpGetJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    https
      .get(url, options, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            resolve({ statusCode: res.statusCode, json });
          } catch (_error) {
            reject(createTaggedError('BILIBILI_INVALID_RESPONSE', 'Bilibili 返回了非 JSON 响应'));
          }
        });
      })
      .on('error', (error) => {
        reject(createTaggedError('BILIBILI_NETWORK_ERROR', `网络请求失败: ${error.code || error.message}`));
      });
  });
}

function resolveMidFromInput(username, defaultMid) {
  const input = String(username || '').trim();
  if (!input) return null;
  if (/^\d+$/.test(input)) return input;
  if (input === '兜丢兜大王') return String(defaultMid || '').trim() || null;
  return null;
}

function createBilibiliRequestOptions() {
  return {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      Referer: 'https://www.bilibili.com',
    },
    timeout: 8000,
  };
}

/**
 * 创建 Bilibili 服务
 */
function createBilibiliService({ cacheService, cacheTtlSeconds = 300, defaultMid = '12027943' } = {}) {
  async function fetchFollowerByMid(mid) {
    const relationUrl = `https://api.bilibili.com/x/relation/stat?vmid=${encodeURIComponent(mid)}&jsonp=jsonp`;
    const options = createBilibiliRequestOptions();

    const { statusCode, json } = await httpGetJson(relationUrl, options);

    if (statusCode === 412) {
      throw createTaggedError('BILIBILI_ANTI_CRAWLER', 'Bilibili 接口触发风控（HTTP 412），服务器当前无法直接抓取粉丝数据');
    }

    if (!json || json.code !== 0 || !json.data) {
      throw createTaggedError('BILIBILI_FETCH_FAILED', `Bilibili relation/stat 返回异常: ${json?.message || statusCode || 'unknown'}`);
    }

    return {
      mid: json.data.mid,
      followers: Number(json.data.follower || 0),
      following: Number(json.data.following || 0),
    };
  }

  async function fetchProfileByMid(mid) {
    const profileUrl = `https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(mid)}&photo=true`;
    const { statusCode, json } = await httpGetJson(profileUrl, createBilibiliRequestOptions());

    if (statusCode === 412) {
      throw createTaggedError('BILIBILI_ANTI_CRAWLER', 'Bilibili 接口触发风控（HTTP 412），服务器当前无法直接抓取用户头像');
    }

    if (!json || json.code !== 0 || !json.data || !json.data.card) {
      throw createTaggedError('BILIBILI_PROFILE_FAILED', `Bilibili card 返回异常: ${json?.message || statusCode || 'unknown'}`);
    }

    return {
      mid: String(json.data.card.mid || mid),
      name: String(json.data.card.name || '').trim(),
      avatar: String(json.data.card.face || '').trim(),
    };
  }

  async function fetchUserInfoBySearch(username) {
    const searchUrl = `https://api.bilibili.com/x/web-interface/search/type?search_type=bili_user&keyword=${encodeURIComponent(username)}&page=1&page_size=1`;
    const options = createBilibiliRequestOptions();

    const { statusCode, json } = await httpGetJson(searchUrl, options);

    if (statusCode === 412) {
      throw createTaggedError('BILIBILI_ANTI_CRAWLER', 'Bilibili 接口触发风控（HTTP 412），服务器当前无法直接抓取粉丝数据');
    }

    if (json.code !== 0 || !json.data || !json.data.result || json.data.result.length === 0) {
      throw createTaggedError('BILIBILI_USER_NOT_FOUND', '用户不存在或搜索失败');
    }

    const userInfo = json.data.result[0];
    const relation = await fetchFollowerByMid(userInfo.mid);

    return {
      mid: relation.mid,
      name: userInfo.uname || username,
      followers: relation.followers,
      signature: '',
      avatar: userInfo.upic || '',
      fetchedAt: new Date().toISOString(),
    };
  }

  /**
   * 通过 Bilibili API 获取用户信息
   */
  async function fetchUserInfo(username) {
    const resolvedMid = resolveMidFromInput(username, defaultMid);

    if (resolvedMid) {
      const relation = await fetchFollowerByMid(resolvedMid);
      let profile = null;
      try {
        profile = await fetchProfileByMid(relation.mid);
      } catch (_error) {
        // 头像获取失败不影响粉丝展示
      }

      return {
        mid: relation.mid,
        name: profile?.name || String(username || '').trim() || `MID ${relation.mid}`,
        followers: relation.followers,
        signature: '',
        avatar: profile?.avatar || '',
        fetchedAt: new Date().toISOString(),
      };
    }

    return fetchUserInfoBySearch(username);
  }

  /**
   * 获取用户详细信息
   */
  async function fetchUserDetail(mid) {
    const relation = await fetchFollowerByMid(mid);
    return {
      follower: relation.followers,
      sign: '',
    };
  }

  /**
   * 获取用户信息，带缓存支持
   */
  async function getUserInfo(username) {
    const cacheKey = `bilibili:user:${username}`;

    if (cacheService) {
      const cached = cacheService.get(cacheKey);
      if (cached) {
        return cached;
      }
    }

    try {
      const userInfo = await fetchUserInfo(username);

      if (cacheService) {
        cacheService.set(cacheKey, userInfo, cacheTtlSeconds);
      }

      return userInfo;
    } catch (error) {
      throw error;
    }
  }

  return {
    getUserInfo,
    fetchUserInfo,
    fetchUserDetail,
  };
}

module.exports = {
  createBilibiliService,
};
