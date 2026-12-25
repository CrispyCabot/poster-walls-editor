package dev.chrisbridewell.posterwallseditor;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

/** Saves files to the phone's Downloads folder without a storage permission. */
@CapacitorPlugin(name = "Downloads")
public class DownloadsPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveToMediaStore(call);
            return;
        }
        // Before Android 10, writing to Downloads needs a storage permission, so the system's Save dialog is used.
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mimeType"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("filename"));
        startActivityForResult(call, intent, "createDocumentResult");
    }

    @PluginMethod
    public void open(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse(call.getString("uri")), call.getString("mimeType"))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No app on this phone can open this file.", "NO_VIEWER");
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private void saveToMediaStore(PluginCall call) {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, call.getString("filename"));
        values.put(MediaStore.Downloads.MIME_TYPE, call.getString("mimeType"));
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        try {
            write(uri, call.getString("data"));
        } catch (IOException e) {
            resolver.delete(uri, null, null);
            call.reject("Could not save the file to Downloads.", e);
            return;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.Downloads.IS_PENDING, 0);
        resolver.update(uri, done, null, null);
        call.resolve(result(uri, true));
    }

    @ActivityCallback
    private void createDocumentResult(PluginCall call, ActivityResult activityResult) {
        if (activityResult.getResultCode() != Activity.RESULT_OK) {
            call.reject("Save canceled", "CANCELED");
            return;
        }
        Uri uri = activityResult.getData().getData();
        try {
            write(uri, call.getString("data"));
        } catch (IOException e) {
            call.reject("Could not save the file.", e);
            return;
        }
        call.resolve(result(uri, false));
    }

    private void write(Uri uri, String base64) throws IOException {
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
            out.write(Base64.decode(base64, Base64.DEFAULT));
        }
    }

    private JSObject result(Uri uri, boolean inDownloads) {
        JSObject result = new JSObject();
        result.put("uri", uri.toString());
        result.put("name", displayName(uri));
        result.put("inDownloads", inDownloads);
        return result;
    }

    // Android renames a file whose name is taken, such as "plan (1).pdf", so the saved name is read back.
    private String displayName(Uri uri) {
        try (Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            cursor.moveToFirst();
            return cursor.getString(0);
        }
    }
}
