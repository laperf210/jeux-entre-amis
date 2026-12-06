@echo off
rem A lancer UNE fois : clic droit > Executer en tant qu'administrateur.
rem Autorise les telephones des joueurs a joindre le serveur du quiz (port 8770) sur ce PC.
netsh advfirewall firewall add rule name="Quiz Party (port 8770)" dir=in action=allow protocol=TCP localport=8770 profile=any
pause
