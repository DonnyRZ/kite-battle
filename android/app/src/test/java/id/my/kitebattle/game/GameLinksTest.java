package id.my.kitebattle.game;

import org.junit.Test;
import static org.junit.Assert.*;

public class GameLinksTest {
    @Test public void onlyGameInvitesMayEnterTheApp() {
        String root = "https://kite-battle.my.id/";
        assertEquals("AB23YZ", GameLinks.invite(root + "?join=AB23YZ"));
        for (String url : new String[]{null, root, root + "?join=AB23YZ&next=foo",
               root + "?join=AB23YZ#anything", root + "?join=123456", root + "?join=ABC",
               root + "?join=AB%32ZYX", "https://kite-battle.my.id.evil.example/?join=AB23YZ",
               "http://kite-battle.my.id/?join=AB23YZ"}) {
            assertNull(GameLinks.invite(url));
        }
    }

    @Test public void onlyPackagedEntryCanBeTopLevel() {
        assertTrue(GameLinks.accepts(GameLinks.HOME, true));
        assertTrue(GameLinks.accepts(GameLinks.HOME + "?join=AB23YZ", true));
        assertFalse(GameLinks.accepts(GameLinks.HOME + "?join=A&next=evil", true));
        assertFalse(GameLinks.accepts("https://localhost/image.png", true));
        assertFalse(GameLinks.accepts("https://kite-battle.my.id/api/login", true));
    }

    @Test public void restrictOriginsAndBundledAssets() {
        assertTrue(GameLinks.accepts("https://localhost/shared/combat.js", false));
        assertTrue(GameLinks.accepts("https://localhost/duel/art/blue%20kite.png?v=2", false));
        assertTrue(GameLinks.accepts("https://kite-battle.my.id/api/login", false));
        for (String url : new String[]{"file:///data/local/a", "content://private/a", "javascript:void(0)",
               "http://localhost/index.html", "https://localhost:3000/index.html",
               "https://localhost.evil.example/index.html", "https://localhost@evil.example/a.js",
               "https://localhost/%2e%2e/secret", "https://localhost/android_asset/index.html",
               "https://kite-battle.my.id/api/%2e%2e/index.html", "https://kite-battle.my.id/file.js"}) {
            assertFalse(url, GameLinks.accepts(url, false));
        }
    }
}
