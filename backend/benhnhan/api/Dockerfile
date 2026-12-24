FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/benhnhan/api/BenhNhan.csproj backend/benhnhan/api/
COPY backend/benhnhan/BLL/BLL.csproj backend/benhnhan/BLL/
COPY backend/benhnhan/DAL/DAL.csproj backend/benhnhan/DAL/
COPY backend/benhnhan/Model/Model.csproj backend/benhnhan/Model/
COPY backend/benhnhan/Common/Common.csproj backend/benhnhan/Common/
RUN dotnet restore backend/benhnhan/api/BenhNhan.csproj
COPY backend/benhnhan/api/ backend/benhnhan/api/
COPY backend/benhnhan/ backend/benhnhan/
RUN dotnet publish backend/benhnhan/api/BenhNhan.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.Patient.dll"]
