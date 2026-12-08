package com.ultramuslim.salahtimes;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SalahAlarmPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
