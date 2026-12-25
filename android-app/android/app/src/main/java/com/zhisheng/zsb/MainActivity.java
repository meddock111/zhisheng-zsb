package com.zhisheng.zsb;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WordSpeechPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
