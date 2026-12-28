export function ShelfAttribution() {
  return (
    <div className="shelf-attribution">
      <p>
        部分条目信息与封面来源：
        <a href="https://bgm.tv" target="_blank" rel="noopener noreferrer">
          Bangumi 番组计划
        </a>
      </p>
      <p>
        部分游戏数据与封面来源：
        <a
          href="https://store.steampowered.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          Steam
        </a>
      </p>
      <p>
        影视数据与海报来源：
        <a
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noopener noreferrer"
        >
          TMDB
        </a>
        （This product uses the TMDB API but is not endorsed or certified by
        TMDB.）
      </p>
    </div>
  );
}
