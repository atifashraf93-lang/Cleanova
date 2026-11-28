package pk.smaa.cleanova;

import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Read-only phone security check: lock, debugging, root, patch level, VPN and an audit of installed apps.
 *  It only looks; changing anything is left to the person (Settings / uninstall screens). */
@CapacitorPlugin(name = "Security")
public class SecurityPlugin extends Plugin {

    private Context ctx() { return getContext(); }

    private static int sget(Context c, String key, int def) {
        try { return Settings.Global.getInt(c.getContentResolver(), key, def); } catch (Throwable t) { return def; }
    }

    private static boolean rooted() {
        try {
            String[] paths = { "/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/app/Superuser.apk", "/data/local/xbin/su", "/data/local/bin/su", "/system/sd/xbin/su", "/su/bin/su", "/magisk" };
            for (String p : paths) if (new File(p).exists()) return true;
            String tags = Build.TAGS;
            if (tags != null && tags.contains("test-keys")) return true;
        } catch (Throwable t) { /* ignore */ }
        return false;
    }

    @PluginMethod
    public void audit(PluginCall call) {
        JSObject o = new JSObject();
        Context c = ctx();
        try {
            KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
            o.put("lock", km != null && km.isDeviceSecure());
        } catch (Throwable t) { /* unknown */ }
        o.put("adb", sget(c, Settings.Global.ADB_ENABLED, 0) == 1);
        o.put("dev", sget(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1);
        o.put("root", rooted());
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("release", Build.VERSION.RELEASE);
        o.put("model", Build.MANUFACTURER + " " + Build.MODEL);
        try { o.put("patch", Build.VERSION.SDK_INT >= 23 ? Build.VERSION.SECURITY_PATCH : ""); } catch (Throwable t) { o.put("patch", ""); }
        try {
            DevicePolicyManager dp = (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE);
            int s = dp == null ? 0 : dp.getStorageEncryptionStatus();
            o.put("enc", s == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE || s == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_PER_USER || s == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_DEFAULT_KEY);
        } catch (Throwable t) { /* unknown */ }
        try {
            ConnectivityManager cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
            boolean vpn = false;
            if (cm != null) {
                Network[] all = cm.getAllNetworks();
                for (Network n : all) {
                    NetworkCapabilities nc = cm.getNetworkCapabilities(n);
                    if (nc != null && nc.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) vpn = true;
                }
            }
            o.put("vpn", vpn);
        } catch (Throwable t) { /* unknown */ }
        call.resolve(o);
    }

    private static final String[][] GROUPS = {
        { "camera", "android.permission.CAMERA" },
        { "mic", "android.permission.RECORD_AUDIO" },
        { "loc", "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION" },
        { "bgloc", "android.permission.ACCESS_BACKGROUND_LOCATION" },
        { "sms", "android.permission.READ_SMS", "android.permission.RECEIVE_SMS", "android.permission.SEND_SMS" },
        { "contacts", "android.permission.READ_CONTACTS" },
        { "calls", "android.permission.READ_CALL_LOG", "android.permission.CALL_PHONE" },
        { "files", "android.permission.MANAGE_EXTERNAL_STORAGE" },
        { "overlay", "android.permission.SYSTEM_ALERT_WINDOW" },
        { "install", "android.permission.REQUEST_INSTALL_PACKAGES" },
    };

    @PluginMethod
    public void apps(PluginCall call) {
        final Context c = ctx();
        final PackageManager pm = c.getPackageManager();
        List<JSObject> out = new ArrayList<>();
        try {
            List<PackageInfo> all = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS);
            for (PackageInfo pi : all) {
                ApplicationInfo ai = pi.applicationInfo;
                if (ai == null) continue;
                boolean system = (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0 && (ai.flags & ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0;
                if (system) continue;
                if (pi.packageName.equals(c.getPackageName())) continue;
                String[] req = pi.requestedPermissions;
                int[] fl = pi.requestedPermissionsFlags;
                JSArray perms = new JSArray();
                if (req != null && fl != null) {
                    for (String[] g : GROUPS) {
                        boolean has = false;
                        for (int i = 0; i < req.length && !has; i++) {
                            if ((fl[i] & PackageInfo.REQUESTED_PERMISSION_GRANTED) == 0) continue;
                            for (int k = 1; k < g.length; k++) if (g[k].equals(req[i])) has = true;
                        }
                        if (has) perms.put(g[0]);
                    }
                }
                String inst = "";
                try {
                    if (Build.VERSION.SDK_INT >= 30) inst = pm.getInstallSourceInfo(pi.packageName).getInstallingPackageName();
                    else inst = pm.getInstallerPackageName(pi.packageName);
                } catch (Throwable t) { /* ignore */ }
                JSObject a = new JSObject();
                a.put("pkg", pi.packageName);
                String label = pi.packageName;
                try { label = String.valueOf(pm.getApplicationLabel(ai)); } catch (Throwable t) { /* ignore */ }
                a.put("name", label);
                a.put("inst", inst == null ? "" : inst);
                a.put("perms", perms);
                a.put("target", ai.targetSdkVersion);
                a.put("upd", pi.lastUpdateTime);
                out.add(a);
            }
        } catch (Throwable t) {
            call.reject("apps: " + t.getMessage());
            return;
        }
        Collections.sort(out, new Comparator<JSObject>() {
            @Override public int compare(JSObject x, JSObject y) {
                try { return y.getJSONArray("perms").length() - x.getJSONArray("perms").length(); } catch (Throwable t) { return 0; }
            }
        });
        JSArray arr = new JSArray();
        for (JSObject a : out) arr.put(a);
        JSObject r = new JSObject();
        r.put("apps", arr);
        call.resolve(r);
    }

    private void start(Intent i, PluginCall call) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx().startActivity(i);
            call.resolve();
        } catch (Throwable t) { call.reject("open: " + t.getMessage()); }
    }

    /** Opens the system page of one app (permissions, force stop, uninstall) - the person decides there. */
    @PluginMethod
    public void openApp(PluginCall call) {
        String pkg = call.getString("pkg", "");
        start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg)), call);
    }

    @PluginMethod
    public void uninstall(PluginCall call) {
        String pkg = call.getString("pkg", "");
        start(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + pkg)), call);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String k = call.getString("kind", "security");
        String a = Settings.ACTION_SECURITY_SETTINGS;
        if ("dev".equals(k)) a = Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS;
        else if ("update".equals(k)) a = Settings.ACTION_DEVICE_INFO_SETTINGS;
        else if ("vpn".equals(k)) a = Settings.ACTION_VPN_SETTINGS;
        else if ("wifi".equals(k)) a = Settings.ACTION_WIFI_SETTINGS;
        else if ("lock".equals(k)) a = Build.VERSION.SDK_INT >= 28 ? Settings.ACTION_SECURITY_SETTINGS : Settings.ACTION_SECURITY_SETTINGS;
        Intent i = new Intent(a);
        try { start(i, call); } catch (Throwable t) { start(new Intent(Settings.ACTION_SETTINGS), call); }
    }
}
