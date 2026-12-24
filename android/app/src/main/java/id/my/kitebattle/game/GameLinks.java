package id.my.kitebattle.game;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only accept routes the client understands. Never concatenate an incoming URL into JS. */
final class GameLinks {
    static final String ORIGIN = "https://localhost";
    static final String HOME = ORIGIN + "/index.html";
    static final String SITE = "https://kite-battle.my.id";
    private static final Pattern INVITE = Pattern.compile(
        Pattern.quote(SITE) + "/[?]join=([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6})");
    private static final Pattern DOCUMENT = Pattern.compile(
        Pattern.quote(HOME) + "(?:[?]join=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6})?(?:#.*)?");

    private GameLinks() {}

    static String invite(String url) {
        if (url == null) return null;
        Matcher m = INVITE.matcher(url);
        return m.matches() ? m.group(1) : null;
    }

    static boolean document(String url) {
        return url != null && DOCUMENT.matcher(url).matches();
    }

    static boolean accepts(String url, boolean mainFrame) {
        if (mainFrame) return document(url);
        if (url == null) return false;
        try {
            URI uri = URI.create(url);
            if (!"https".equals(uri.getScheme())) return false;
            String path = uri.getPath();
            if (path == null || path.contains("\\") || path.indexOf(0) >= 0) return false;
            for (String part : path.split("/")) {
                if (part.equals(".") || part.equals("..")) return false;
            }
            if ("localhost".equals(uri.getRawAuthority())) {
                return !path.startsWith("/android_asset/") && !path.startsWith("/android_res/");
            }
            return "kite-battle.my.id".equals(uri.getRawAuthority()) && path.startsWith("/api/");
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
