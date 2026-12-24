package com.ultramuslim.salahtimes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

public class AdhanAlertActivity extends AppCompatActivity {

    public static final String ACTION_CLOSE_ALERT_UI = "com.ultramuslim.salahtimes.CLOSE_ALERT_UI";
    private boolean closeReceiverRegistered = false;
    private long createdAtMs = 0L;

    private final BroadcastReceiver closeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createdAtMs = System.currentTimeMillis();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        setContentView(R.layout.activity_adhan_alert);

        String title = getIntent().getStringExtra("title");
        String body = getIntent().getStringExtra("body");

        TextView titleView = findViewById(R.id.alert_title);
        TextView bodyView = findViewById(R.id.alert_body);
        if (title != null) titleView.setText(title);
        if (body != null) bodyView.setText(body);

        Button stopBtn = findViewById(R.id.btn_stop_adhan);
        Button openBtn = findViewById(R.id.btn_open_app);

        stopBtn.setOnClickListener(v -> stopAndClose(false));
        openBtn.setOnClickListener(v -> stopAndClose(true));

        IntentFilter filter = new IntentFilter(ACTION_CLOSE_ALERT_UI);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(closeReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(closeReceiver, filter);
        }
        closeReceiverRegistered = true;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
            || keyCode == KeyEvent.KEYCODE_VOLUME_UP
            || keyCode == KeyEvent.KEYCODE_BACK) {
            stopAndClose(false);
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Pulling down the notification bar while the lock-screen alert is shown stops Adhan
        if (!hasFocus && (System.currentTimeMillis() - createdAtMs) > 1200L && SalahAudioService.isPlaying()) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null || pm.isInteractive()) {
                stopAndClose(false);
            }
        }
    }

    private void stopAndClose(boolean openMainApp) {
        SalahAudioService.stopService(this);
        if (openMainApp) {
            Intent main = new Intent(this, MainActivity.class);
            main.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            main.putExtra(SalahAlarmReceiver.EXTRA_STOP_ADHAN, true);
            startActivity(main);
        }
        finish();
    }

    @Override
    protected void onDestroy() {
        if (closeReceiverRegistered) {
            try { unregisterReceiver(closeReceiver); } catch (Exception ignored) {}
            closeReceiverRegistered = false;
        }
        super.onDestroy();
    }
}
