package com.aihome.tavern;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 酒馆 · 离线壳（M1）
 *
 * 127.0.0.1 上起一个只读服务，把 assets 发给 WebView。
 * 原生只做一件事：帮页面选一张角色卡（JSON / PNG），把内容读出来。
 */
public class MainActivity extends Activity {

    private WebView web;
    private ServerSocket server;
    private int port;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private static final int PICK_CARD = 2001;
    private static final int SAVE_TEXT = 2002;

    private volatile String pendingResult = "";
    private volatile String pendingSave = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);

        int[] want = new int[]{8761, 8762, 8763, 8764};
        for (int p : want) {
            try {
                server = new ServerSocket(p, 8, InetAddress.getByName("127.0.0.1"));
                port = p;
                break;
            } catch (IOException ignored) {
            }
        }
        if (server == null) {
            try {
                server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
                port = server.getLocalPort();
            } catch (IOException e) {
                finish();
                return;
            }
        }
        pool.submit(this::serveLoop);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Tavern");
        setContentView(web);
        web.loadUrl("http://127.0.0.1:" + port + "/");
    }

    /** 页面用的手 */
    private class Bridge {
        @JavascriptInterface
        public void pickCard() {
            runOnUiThread(() -> {
                Intent it = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                it.addCategory(Intent.CATEGORY_OPENABLE);
                it.setType("*/*");
                startActivityForResult(it, PICK_CARD);
            });
        }

        /** 页面轮询这个：空 = 还没选好；否则 "json:..." / "png:<base64>" */
        @JavascriptInterface
        public String cardResult() {
            String r = pendingResult;
            pendingResult = "";
            return r;
        }

        @JavascriptInterface
        public void saveText(String name, String content) {
            runOnUiThread(() -> {
                pendingSave = content;
                Intent it = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                it.addCategory(Intent.CATEGORY_OPENABLE);
                it.setType("application/json");
                it.putExtra(Intent.EXTRA_TITLE, name);
                startActivityForResult(it, SAVE_TEXT);
            });
        }

        @JavascriptInterface
        public void copyText(String t) {
            try {
                android.content.ClipboardManager cm =
                        (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                cm.setPrimaryClip(android.content.ClipData.newPlainText("tavern", t));
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String version() {
            return "0.1";
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == SAVE_TEXT) {
            if (res == RESULT_OK && data != null && data.getData() != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    if (out != null) out.write(pendingSave.getBytes("UTF-8"));
                } catch (Exception ignored) {
                }
            }
            return;
        }
        if (req != PICK_CARD) return;
        if (res != RESULT_OK || data == null || data.getData() == null) {
            pendingResult = "cancel:";
            return;
        }
        Uri uri = data.getData();
        pool.submit(() -> {
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) { pendingResult = "err:打不开这个文件"; return; }
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                byte[] all = bos.toByteArray();
                boolean png = all.length > 8 && (all[0] & 0xFF) == 0x89 && all[1] == 'P' && all[2] == 'N' && all[3] == 'G';
                if (png) {
                    pendingResult = "png:" + Base64.encodeToString(all, Base64.NO_WRAP);
                } else {
                    pendingResult = "json:" + new String(all, "UTF-8");
                }
            } catch (Exception e) {
                pendingResult = "err:" + e.getMessage();
            }
        });
    }

    private void serveLoop() {
        while (true) {
            try (Socket c = server.accept()) {
                handle(c);
            } catch (IOException ignored) {
            }
        }
    }

    private void handle(Socket c) throws IOException {
        InputStream in = c.getInputStream();
        OutputStream out = c.getOutputStream();
        byte[] head = new byte[8192];
        int n = in.read(head);
        if (n <= 0) return;
        String req = new String(head, 0, n, "UTF-8");
        String path = "/";
        try {
            path = req.split(" ")[1];
        } catch (Exception ignored) {
        }
        if (path.startsWith("/")) path = path.substring(1);
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        if (path.isEmpty()) path = "index.html";
        byte[] body = null;
        try (InputStream a = getAssets().open(path)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int k;
            while ((k = a.read(b)) > 0) bos.write(b, 0, k);
            body = bos.toByteArray();
        } catch (IOException e) {
            body = "not found".getBytes("UTF-8");
        }
        String type = path.endsWith(".html") ? "text/html; charset=utf-8"
                : path.endsWith(".js") ? "application/javascript; charset=utf-8"
                : path.endsWith(".css") ? "text/css; charset=utf-8"
                : "application/octet-stream";
        String h = "HTTP/1.1 200 OK\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
        out.write(h.getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }
}
