use base64::Engine;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::net::TcpStream;
use std::time::Duration;

#[derive(Debug, Serialize, Deserialize)]
pub struct PrinterInfo {
    pub name: String,
    pub is_default: bool,
}

#[tauri::command]
pub async fn get_printers() -> Result<Vec<PrinterInfo>, String> {
    #[cfg(windows)]
    {
        use std::ptr::null_mut;
        use winapi::um::winspool::{
            EnumPrintersW, GetDefaultPrinterW, PRINTER_ENUM_LOCAL, PRINTER_INFO_2W,
        };

        let mut default_name_buf = [0u16; 512];
        let mut default_name_len = default_name_buf.len() as u32;
        let default_printer = unsafe {
            if GetDefaultPrinterW(default_name_buf.as_mut_ptr(), &mut default_name_len) != 0 {
                String::from_utf16_lossy(&default_name_buf[..default_name_len as usize - 1])
            } else {
                String::new()
            }
        };

        let mut bytes_needed: u32 = 0;
        let mut count: u32 = 0;

        unsafe {
            EnumPrintersW(
                PRINTER_ENUM_LOCAL,
                null_mut(),
                2,
                null_mut(),
                0,
                &mut bytes_needed,
                &mut count,
            );
        }

        if bytes_needed == 0 {
            return Ok(Vec::new());
        }

        let mut buffer: Vec<u8> = vec![0; bytes_needed as usize];
        let res = unsafe {
            EnumPrintersW(
                PRINTER_ENUM_LOCAL,
                null_mut(),
                2,
                buffer.as_mut_ptr(),
                bytes_needed,
                &mut bytes_needed,
                &mut count,
            )
        };

        if res == 0 {
            return Err("Failed to enumerate local printers".to_string());
        }

        let mut printers = Vec::new();
        let p_info = buffer.as_ptr() as *const PRINTER_INFO_2W;

        for i in 0..count {
            let info = unsafe { &*p_info.add(i as usize) };
            if !info.pPrinterName.is_null() {
                let name = unsafe {
                    let mut len = 0;
                    while *info.pPrinterName.add(len) != 0 {
                        len += 1;
                    }
                    String::from_utf16_lossy(std::slice::from_raw_parts(info.pPrinterName, len))
                };
                let is_default = name == default_printer;
                printers.push(PrinterInfo { name, is_default });
            }
        }

        Ok(printers)
    }

    #[cfg(not(windows))]
    {
        Ok(Vec::new())
    }
}

#[tauri::command]
pub async fn print_raw(printer_name: String, data_base64: String) -> Result<bool, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&data_base64)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    #[cfg(windows)]
    {
        use std::ptr::null_mut;
        use winapi::um::winspool::{
            ClosePrinter, EndDocPrinter, EndPagePrinter, OpenPrinterW, StartDocPrinterW,
            StartPagePrinter, WritePrinter, DOC_INFO_1W,
        };

        let mut printer_name_utf16: Vec<u16> = printer_name.encode_utf16().chain(std::iter::once(0)).collect();
        let mut handle = null_mut();

        let open_res = unsafe { OpenPrinterW(printer_name_utf16.as_mut_ptr(), &mut handle, null_mut()) };
        if open_res == 0 || handle.is_null() {
            return Err(format!("Could not open printer '{}'", printer_name));
        }

        let doc_name: Vec<u16> = "POS Receipt\0".encode_utf16().collect();
        let datatype: Vec<u16> = "RAW\0".encode_utf16().collect();

        let mut doc_info = DOC_INFO_1W {
            pDocName: doc_name.as_ptr() as *mut u16,
            pOutputFile: null_mut(),
            pDatatype: datatype.as_ptr() as *mut u16,
        };

        unsafe {
            let doc_id = StartDocPrinterW(handle, 1, &mut doc_info as *mut _ as *mut u8);
            if doc_id == 0 {
                ClosePrinter(handle);
                return Err(format!("StartDocPrinterW failed for '{}'", printer_name));
            }

            StartPagePrinter(handle);

            let mut written: u32 = 0;
            let write_res = WritePrinter(
                handle,
                bytes.as_ptr() as *mut _,
                bytes.len() as u32,
                &mut written,
            );

            EndPagePrinter(handle);
            EndDocPrinter(handle);
            ClosePrinter(handle);

            if write_res == 0 || (written as usize) != bytes.len() {
                return Err(format!("WritePrinter wrote {} of {} bytes", written, bytes.len()));
            }
        }

        Ok(true)
    }

    #[cfg(not(windows))]
    {
        Err("Direct raw printing is currently only supported on Windows".to_string())
    }
}

#[tauri::command]
pub async fn print_network(ip: String, port: u16, data_base64: String) -> Result<bool, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(&data_base64)
        .map_err(|e| format!("Base64 decode error: {}", e))?;

    let addr = format!("{}:{}", ip, port);
    let socket_addr = addr
        .parse()
        .map_err(|e| format!("Invalid IP/port format '{}': {}", addr, e))?;

    let mut stream = TcpStream::connect_timeout(&socket_addr, Duration::from_secs(4))
        .map_err(|e| format!("Could not connect to printer at {}: {}", addr, e))?;

    stream
        .write_all(&bytes)
        .map_err(|e| format!("Failed to write data to network printer {}: {}", addr, e))?;

    stream
        .flush()
        .map_err(|e| format!("Failed to flush stream to network printer {}: {}", addr, e))?;

    Ok(true)
}
