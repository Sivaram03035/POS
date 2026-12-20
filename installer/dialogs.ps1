<#
.SYNOPSIS
  POS Installer pre-install dialogs: password, mode selection, PG password.
  Exit codes: 0=ok, 1=cancelled, 2=wrong password
#>
param(
  [string]$ConfigPath = (Join-Path $env:TEMP 'pos_install_cfg.txt')
)

try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing

  $cfgPath = $ConfigPath
  $cfgDir = Split-Path -Parent $cfgPath
  if ($cfgDir -and -not (Test-Path $cfgDir)) { New-Item -ItemType Directory -Path $cfgDir -Force | Out-Null }
  if (Test-Path $cfgPath) { Remove-Item -Force $cfgPath }

  # --- Dialog 1: Installer password ---
  $f1 = New-Object System.Windows.Forms.Form
  $f1.Text = 'POS Desktop Suite Installer'
  $f1.Size = New-Object System.Drawing.Size(380, 180)
  $f1.StartPosition = 'CenterScreen'
  $f1.FormBorderStyle = 'FixedDialog'
  $f1.MaximizeBox = $false
  $f1.MinimizeBox = $false
  $f1.TopMost = $true

  $l1 = New-Object System.Windows.Forms.Label
  $l1.Text = 'Enter the installer password to continue:'
  $l1.Location = New-Object System.Drawing.Point(15, 20)
  $l1.Size = New-Object System.Drawing.Size(340, 20)

  $t1 = New-Object System.Windows.Forms.TextBox
  $t1.Location = New-Object System.Drawing.Point(15, 50)
  $t1.Size = New-Object System.Drawing.Size(330, 24)
  $t1.UseSystemPasswordChar = $true

  $bOk1 = New-Object System.Windows.Forms.Button
  $bOk1.Text = 'OK'
  $bOk1.Location = New-Object System.Drawing.Point(180, 90)
  $bOk1.Size = New-Object System.Drawing.Size(75, 28)
  $bOk1.DialogResult = [System.Windows.Forms.DialogResult]::OK

  $bCancel1 = New-Object System.Windows.Forms.Button
  $bCancel1.Text = 'Cancel'
  $bCancel1.Location = New-Object System.Drawing.Point(265, 90)
  $bCancel1.Size = New-Object System.Drawing.Size(75, 28)
  $bCancel1.DialogResult = [System.Windows.Forms.DialogResult]::Cancel

  $f1.Controls.AddRange(@($l1,$t1,$bOk1,$bCancel1))
  $f1.AcceptButton = $bOk1
  $f1.CancelButton = $bCancel1

  $r1 = $f1.ShowDialog()
  if ($r1 -ne [System.Windows.Forms.DialogResult]::OK) { exit 1 }
  if ($t1.Text -ne 'Fenrora-POS-2026') { exit 2 }

  # --- Dialog 2: Installation mode ---
  $f2 = New-Object System.Windows.Forms.Form
  $f2.Text = 'POS Desktop Suite - Select Mode'
  $f2.Size = New-Object System.Drawing.Size(460, 240)
  $f2.StartPosition = 'CenterScreen'
  $f2.FormBorderStyle = 'FixedDialog'
  $f2.MaximizeBox = $false
  $f2.MinimizeBox = $false
  $f2.TopMost = $true

  $l2 = New-Object System.Windows.Forms.Label
  $l2.Text = 'Select POS Installation Mode:'
  $l2.Location = New-Object System.Drawing.Point(15, 15)
  $l2.Size = New-Object System.Drawing.Size(420, 20)

  $rA = New-Object System.Windows.Forms.RadioButton
  $rA.Text = 'Server (Admin + Biller + Backend + Services)'
  $rA.Location = New-Object System.Drawing.Point(20, 45)
  $rA.Size = New-Object System.Drawing.Size(400, 24)

  $rB = New-Object System.Windows.Forms.RadioButton
  $rB.Text = 'Biller Client (connects over LAN)'
  $rB.Location = New-Object System.Drawing.Point(20, 75)
  $rB.Size = New-Object System.Drawing.Size(400, 24)

  $rC = New-Object System.Windows.Forms.RadioButton
  $rC.Text = 'Complete (Single-PC shop: all components)'
  $rC.Location = New-Object System.Drawing.Point(20, 105)
  $rC.Size = New-Object System.Drawing.Size(400, 24)
  $rC.Checked = $true

  $bOk2 = New-Object System.Windows.Forms.Button
  $bOk2.Text = 'Next'
  $bOk2.Location = New-Object System.Drawing.Point(260, 150)
  $bOk2.Size = New-Object System.Drawing.Size(75, 28)
  $bOk2.DialogResult = [System.Windows.Forms.DialogResult]::OK

  $bCancel2 = New-Object System.Windows.Forms.Button
  $bCancel2.Text = 'Cancel'
  $bCancel2.Location = New-Object System.Drawing.Point(345, 150)
  $bCancel2.Size = New-Object System.Drawing.Size(75, 28)
  $bCancel2.DialogResult = [System.Windows.Forms.DialogResult]::Cancel

  $f2.Controls.AddRange(@($l2,$rA,$rB,$rC,$bOk2,$bCancel2))
  $f2.AcceptButton = $bOk2
  $f2.CancelButton = $bCancel2

  $r2 = $f2.ShowDialog()
  if ($r2 -ne [System.Windows.Forms.DialogResult]::OK) { exit 1 }

  if ($rA.Checked) { $mode = 'server' }
  elseif ($rB.Checked) { $mode = 'biller' }
  else { $mode = 'complete' }

  # --- Dialog 3: PostgreSQL password (server/complete only) ---
  $pgpass = ''
  if ($mode -eq 'server' -or $mode -eq 'complete') {
    $f3 = New-Object System.Windows.Forms.Form
    $f3.Text = 'PostgreSQL Configuration'
    $f3.Size = New-Object System.Drawing.Size(440, 210)
    $f3.StartPosition = 'CenterScreen'
    $f3.FormBorderStyle = 'FixedDialog'
    $f3.MaximizeBox = $false
    $f3.MinimizeBox = $false
    $f3.TopMost = $true

    $l3a = New-Object System.Windows.Forms.Label
    $l3a.Text = 'PostgreSQL must be installed separately.'
    $l3a.Location = New-Object System.Drawing.Point(15, 15)
    $l3a.Size = New-Object System.Drawing.Size(400, 20)

    $l3b = New-Object System.Windows.Forms.Label
    $l3b.Text = 'Enter the postgres superuser password:'
    $l3b.Location = New-Object System.Drawing.Point(15, 40)
    $l3b.Size = New-Object System.Drawing.Size(400, 20)

    $t3 = New-Object System.Windows.Forms.TextBox
    $t3.Location = New-Object System.Drawing.Point(15, 65)
    $t3.Size = New-Object System.Drawing.Size(390, 24)
    $t3.UseSystemPasswordChar = $true

    $bOk3 = New-Object System.Windows.Forms.Button
    $bOk3.Text = 'Next'
    $bOk3.Location = New-Object System.Drawing.Point(240, 105)
    $bOk3.Size = New-Object System.Drawing.Size(75, 28)
    $bOk3.DialogResult = [System.Windows.Forms.DialogResult]::OK

    $bCancel3 = New-Object System.Windows.Forms.Button
    $bCancel3.Text = 'Cancel'
    $bCancel3.Location = New-Object System.Drawing.Point(325, 105)
    $bCancel3.Size = New-Object System.Drawing.Size(75, 28)
    $bCancel3.DialogResult = [System.Windows.Forms.DialogResult]::Cancel

    $f3.Controls.AddRange(@($l3a,$l3b,$t3,$bOk3,$bCancel3))
    $f3.AcceptButton = $bOk3
    $f3.CancelButton = $bCancel3

    $r3 = $f3.ShowDialog()
    if ($r3 -ne [System.Windows.Forms.DialogResult]::OK) { exit 1 }
    $pgpass = $t3.Text
  }

  # Write results (line1=mode, line2=pgpass)
  Set-Content -Path $cfgPath -Value $mode -Encoding UTF8
  Add-Content -Path $cfgPath -Value $pgpass -Encoding UTF8
  exit 0
}
catch {
  try {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show("Installer dialog error: $($_.Exception.Message)", "POS Installer", 'OK', 'Error') | Out-Null
  } catch {}
  exit 99
}
