# LAN & MongoDB Setup Guide

This guide contains the configuration and firewall commands required to share MongoDB and the local TechDine server over a Local Area Network (LAN).

---

## 1. MongoDB Configuration (`mongod.cfg`)
MongoDB by default listens only on `localhost` (`127.0.0.1`). To allow connections from other machines in the LAN:

1. Open **Notepad** (or any text editor) as **Administrator**.
2. Open the MongoDB configuration file (typically located at):
   `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg`
3. Edit the `net` configuration under `# network interfaces`:
   ```yaml
   net:
     port: 27017
     bindIp: 127.0.0.1,192.168.100.13
   ```
   *(Replace `192.168.100.13` with the actual static LAN IP of the host machine, or use `0.0.0.0` to listen on all interfaces).*
4. Save the file and **Restart** the **MongoDB Server** service in Windows Services (`services.msc`).

---

## 2. Windows Firewall Rules (Run as Administrator)

Allow inbound traffic through the Windows Defender Firewall.

### Option A: PowerShell Commands
Open PowerShell as Administrator and run:

#### Allow TechDine Node/Express Server (Port 3001)
```powershell
New-NetFirewallRule -DisplayName "TechDine Local Server" -Direction Inbound -LocalPort 3001 -Protocol TCP -Action Allow
```

#### Allow Direct MongoDB Server (Port 27017)
```powershell
New-NetFirewallRule -DisplayName "MongoDB LAN Access" -Direction Inbound -LocalPort 27017 -Protocol TCP -Action Allow
```

### Option B: Command Prompt (CMD) Commands
Open Command Prompt (cmd.exe) as Administrator and run:

#### Allow TechDine Node/Express Server (Port 3001)
```cmd
netsh advfirewall firewall add rule name="TechDine Local Server" dir=in action=allow protocol=TCP localport=3001
```

#### Allow Direct MongoDB Server (Port 27017)
```cmd
netsh advfirewall firewall add rule name="MongoDB LAN Access" dir=in action=allow protocol=TCP localport=27017
```


---

## 3. Windows Network Profile
Ensure the connected network profile is set to **Private** on both the host and client machines:
1. Go to Windows **Settings** > **Network & Internet** > **Wi-Fi** (or **Ethernet**).
2. Click on the connected network.
3. Select **Private** as the Network profile type.
