def like_pattern(text: str) -> str:
    """Build a safe ILIKE '%text%' pattern. Use together with escape="\\\\"."""
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
