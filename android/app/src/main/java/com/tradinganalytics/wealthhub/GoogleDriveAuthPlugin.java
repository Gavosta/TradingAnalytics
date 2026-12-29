package com.tradinganalytics.wealthhub;

import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONException;

/**
 * Silent Google Drive OAuth token refresher for Android using Google Play Services
 * AuthorizationClient. Once the user has granted the requested scopes a single time,
 * Play Services can silently mint fresh access tokens across app restarts and token
 * expirations without showing any UI or forcing the user to sign in again.
 */
@CapacitorPlugin(name = "GoogleDriveAuth")
public class GoogleDriveAuthPlugin extends Plugin {

    private static final String TAG = "GoogleDriveAuthPlugin";

    @PluginMethod
    public void silentAuthorize(PluginCall call) {
        JSArray scopesArray = call.getArray("scopes");
        Set<String> uniqueScopes = new LinkedHashSet<>();
        uniqueScopes.add("https://www.googleapis.com/auth/userinfo.email");
        uniqueScopes.add("https://www.googleapis.com/auth/userinfo.profile");
        uniqueScopes.add("openid");

        if (scopesArray != null) {
            for (int i = 0; i < scopesArray.length(); i++) {
                try {
                    String scope = scopesArray.getString(i);
                    if (scope != null && !scope.trim().isEmpty()) {
                        uniqueScopes.add(scope.trim());
                    }
                } catch (JSONException e) {
                    Log.w(TAG, "Ignoring invalid scope entry", e);
                }
            }
        } else {
            uniqueScopes.add("https://www.googleapis.com/auth/drive.file");
        }

        List<Scope> scopes = new ArrayList<>(uniqueScopes.size());
        for (String s : uniqueScopes) {
            scopes.add(new Scope(s));
        }

        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(scopes)
            .build();

        Identity.getAuthorizationClient(getContext())
            .authorize(request)
            .addOnSuccessListener(result -> {
                JSObject ret = new JSObject();
                if (result.hasResolution()) {
                    ret.put("accessToken", JSONObjectNull());
                    ret.put("needsInteractive", true);
                } else {
                    String token = result.getAccessToken();
                    if (token != null && !token.isEmpty()) {
                        ret.put("accessToken", token);
                        ret.put("needsInteractive", false);
                    } else {
                        ret.put("accessToken", JSONObjectNull());
                        ret.put("needsInteractive", true);
                    }
                }
                call.resolve(ret);
            })
            .addOnFailureListener(e -> {
                Log.w(TAG, "Silent Drive authorization failed: " + e.getMessage());
                JSObject ret = new JSObject();
                ret.put("accessToken", JSONObjectNull());
                ret.put("needsInteractive", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "Authorization failed");
                call.resolve(ret);
            });
    }

    private Object JSONObjectNull() {
        return org.json.JSONObject.NULL;
    }
}
