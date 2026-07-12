$wtpBase = if ($env:ZINGBITE_WTP_DIR) { $env:ZINGBITE_WTP_DIR } else { "C:\Users\HP\eclipse-workspace\.metadata\.plugins\org.eclipse.wst.server.core\tmp0\wtpwebapps\zingbite" }
$libJars = Get-ChildItem (Join-Path $wtpBase "WEB-INF\lib\*.jar") | ForEach-Object { $_.FullName }
$targetClasses = "d:\ZingBite\zingbite\target\classes"
$resources = "d:\ZingBite\zingbite\src\main\resources"
$classpath = ($libJars + $targetClasses + $resources) -join ";"

$java = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME "bin\java.exe" } else { "C:\Program Files\Java\jdk-25.0.2\bin\java.exe" }
& $java -cp $classpath com.app.zingbiteutils.DatabaseIndexInitializer
