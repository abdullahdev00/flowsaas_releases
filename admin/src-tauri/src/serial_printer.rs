use base64::Engine;
use serde::{Deserialize, Serialize};
use serialport::SerialPortType;
use std::time::Duration;

#[derive(Debug, Serialize, Deserialize)]
pub struct SerialPortInfo {
    pub port_name: String,
    pub port_type: String,
}

#[tauri::command]
pub async fn get_serial_ports() -> Result<Vec<SerialPortInfo>, String> {
    let ports = serialport::available_ports()
        .map_err(|e| format!("Failed to list serial ports: {}", e))?;

    let mut result = Vec::new();
    for p in ports {
        let p_type = match p.port_type {
            SerialPortType::BluetoothPort => "Bluetooth SPP".to_string(),
            SerialPortType::UsbPort(info) => {
                format!("USB (VID:{:04x} PID:{:04x})", info.vid, info.pid)
            }
            SerialPortType::PciPort => "PCI Serial".to_string(),
            SerialPortType::Unknown => "Serial COM Port".to_string(),
        };

        result.push(SerialPortInfo {
            port_name: p.port_name,
            port_type: p_type,
        });
    }

    Ok(result)
}

#[tauri::command]
pub async fn print_serial(
    port_name: String,
    baud_rate: Option<u32>,
    data_base64: String,
) -> Result<bool, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&data_base64)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    let rate = baud_rate.unwrap_or(9600);

    let mut port = serialport::new(&port_name, rate)
        .data_bits(serialport::DataBits::Eight)
        .parity(serialport::Parity::None)
        .stop_bits(serialport::StopBits::One)
        .flow_control(serialport::FlowControl::None)
        .timeout(Duration::from_secs(5))
        .open()
        .map_err(|e| format!("Could not open serial port '{}': {}", port_name, e))?;

    port.write_all(&bytes)
        .map_err(|e| format!("Failed to write data to serial port '{}': {}", port_name, e))?;

    port.flush()
        .map_err(|e| format!("Failed to flush serial port '{}': {}", port_name, e))?;

    Ok(true)

}
